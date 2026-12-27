import { Client, type Room } from "@colyseus/sdk";
import { afterEach, describe, expect, it } from "vitest";
import type { ErrorCode } from "@/shared/contracts/errors";
import type { ServerEventName, ServerEvents } from "@/shared/contracts/events";
import type { ClientMessages } from "@/shared/contracts/messages";
import { MATCH_LIST_ROOM, MATCH_ROOM } from "@/shared/contracts/rooms";
import {
  BUILT_IN_CARDS,
  COLLECTION_SIZE,
  DEFAULT_DECK,
  type CollectionCard,
} from "@/shared/content/deck";
import {
  SACRED_TREE_ESSENCE_ID,
  SPAWN_FIXTURE,
} from "@/shared/content/fixtures";
import {
  packIndex,
  unpackIndex,
  type CellOffset,
} from "@/shared/content/map/grid";
import type { LobbyStatus } from "@/shared/content/lobby";
import {
  DEFAULT_LOBBY_CONFIG,
  gridKindChoiceOf,
  HOSTED_SIMULATION_SPEED,
  presetChoiceOf,
  seatCount,
  type LobbyConfig,
} from "@/shared/content/lobbyConfig";
import { cardCopySignature } from "@/shared/content/cards/CardCopy";
import { LOOT_CARDS } from "@/shared/content/cards/Loot/loot.cards";
import { roomForCard } from "@/shared/content/Testing/cardRoom";
import { RACE_PRESET } from "@/shared/content/lobbyPresets/race.preset";
import { NEUTRAL_OWNER_RANK } from "@/shared/content/players";
import { NO_WAYPOINT, type MatchSchema } from "@/shared/schema/MatchSchema";
import { startTestServer, type TestServer } from "./Testing/testServer";

/** Petite carte : la room n'a pas besoin de plus pour être observée. */
const SMALL = {
  ...DEFAULT_LOBBY_CONFIG,
  gridWidth: 12,
  gridHeight: 12,
  staminaRecoveryPerCycle: DEFAULT_LOBBY_CONFIG.staminaRecoveryPerCycle + 1,
};
const SOLO: LobbyConfig = { ...SMALL, teamCount: 1, playersPerTeam: 1 };
const DUEL: LobbyConfig = { ...SMALL, teamCount: 2, playersPerTeam: 1 };

/** Code de fermeture d'un client dont un message n'a pas la bonne forme. */
const CLOSED_WITH_ERROR = 4002;

type ReceivedEvent = {
  [TName in ServerEventName]: { type: TName; payload: ServerEvents[TName] };
}[ServerEventName];

/** Un compte, et le client qui parle en son nom. */
interface Visitor {
  readonly accountId: string;
  readonly token: string;
  readonly client: Client;
}

/** Un compte dans une room, avec tout ce qu'il y a reçu. */
interface Seat {
  readonly room: Room<MatchSchema>;
  readonly accountId: string;
  readonly events: ReceivedEvent[];
  /** La partie telle que ce client la voit. */
  readonly state: MatchSchema;
  /** Pas reçus, dans l'ordre. */
  readonly ticks: number[];
  /** Code de fermeture, une fois la room quittée. */
  closedWith: number | null;
  status(): LobbyStatus;
  send<TName extends keyof ClientMessages>(
    type: TName,
    payload: ClientMessages[TName],
  ): void;
  /** Envoie ce que le contrat interdit. */
  sendRaw(type: string, payload?: unknown): void;
  rejections(): ServerEvents["commandRejected"][];
}

const EVENT_NAMES: ServerEventName[] = [
  "commandRejected",
  "cardPlayed",
  "cardCreated",
  "cardSaved",
  "mapCleared",
];

let server: TestServer | undefined;
const opened: Room[] = [];

async function serve(dev: boolean): Promise<TestServer> {
  server = await startTestServer({ dev });
  return server;
}

/** Un compte neuf, et son client. */
async function visitor(displayName?: string): Promise<Visitor> {
  const account = await server!.signUp(displayName);
  return { ...account, client: clientOf(account.token) };
}

function clientOf(token: string): Client {
  const client = new Client(server!.url);
  client.auth.token = token;
  return client;
}

/** Branche l'écoute d'une room dès qu'elle est rejointe. */
function seat(room: Room, accountId: string): Seat {
  opened.push(room);
  const events: ReceivedEvent[] = [];
  const ticks: number[] = [];
  for (const type of EVENT_NAMES) {
    room.onMessage(type, (payload: never) => events.push({ type, payload }));
  }
  const typed = room as unknown as Room<MatchSchema>;
  room.onStateChange(() => {
    // Un champ jamais écrit n'est pas transmis : pas de pas avant la partie.
    const tick: number | undefined = typed.state.tick;
    if (tick !== undefined && ticks.at(-1) !== tick) ticks.push(tick);
  });
  const entered: Seat = {
    room: typed,
    accountId,
    events,
    ticks,
    closedWith: null,
    get state() {
      return typed.state;
    },
    status: () => typed.state.toJSON() as unknown as LobbyStatus,
    send: (type, payload) => room.send(type, payload),
    sendRaw: (type, payload) => room.send(type, payload),
    rejections: () =>
      events.flatMap((event) =>
        event.type === "commandRejected" ? [event.payload] : [],
      ),
  };
  room.onLeave((code) => {
    entered.closedWith = code;
  });
  return entered;
}

/** Entre dans la room qui attend, ou en ouvre une, sous un compte neuf. */
const quickJoin = async (who?: Visitor) => {
  const { client, accountId } = who ?? (await visitor());
  return seat(await client.joinOrCreate(MATCH_ROOM), accountId);
};
const create = async (config: unknown, who?: Visitor) => {
  const { client, accountId } = who ?? (await visitor());
  return seat(await client.create(MATCH_ROOM, { config }), accountId);
};
const join = async (roomId: string, options: unknown = {}, who?: Visitor) => {
  const { client, accountId } = who ?? (await visitor());
  return seat(await client.joinById(roomId, options as object), accountId);
};

/** Attend qu'une condition devienne vraie : le réseau a son rythme. */
async function until(condition: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 3000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** Places prises ; aucune tant que l'état de la room n'est pas arrivé. */
const taken = (status: Partial<LobbyStatus>) =>
  (status.seats ?? []).filter((place) => place.occupied).length;
const occupied = (status: Partial<LobbyStatus>) =>
  (status.seats ?? []).map((place) => place.occupied);

/** Attend que la room soit pleine, puis demande le lancement. */
async function launch(by: Seat): Promise<void> {
  await until(() => {
    const status: Partial<LobbyStatus> = by.status();
    return !!status.seats?.length && taken(status) === status.seats.length;
  }, "a full room");
  by.send("startMatch", {});
}

/** Attend que la partie tourne chez chacun de ces clients. */
async function running(...seats: Seat[]): Promise<void> {
  await until(
    () =>
      seats.every(
        (entered) =>
          entered.state.phase === "playing" && entered.state.tick > 2,
      ),
    "the game to run",
  );
}

/** Cases des cellules que ce client voit, avec leur essence et leur joueur. */
function cellsOf({ state }: Seat) {
  const width = state.config.get("gridWidth")!;
  return [...state.cells.entries()].map(([key, cell]) => ({
    ...unpackIndex(Number(key), width),
    essenceId: cell.essenceId,
    owner: cell.owner,
  }));
}

/** Le spawn que la partie a posé pour le joueur de ce client. */
function spawnOf(of: Seat): CellOffset {
  const rank = of.state.players.get(of.accountId)!.rank;
  const spawn = cellsOf(of).find(
    (cell) => cell.owner === rank && cell.essenceId === SPAWN_FIXTURE.essenceId,
  );
  if (!spawn) throw new Error("this player has no spawn");
  return spawn;
}

/** Où ce joueur peut poser cette carte : près de son spawn, sur du libre. */
function roomFor(of: Seat, cardId: string): CellOffset {
  return roomForCard(cardId, {
    near: spawnOf(of),
    // Un pickup sous la carte en donnerait une de plus que demandé.
    taken: [
      ...cellsOf(of),
      ...[...of.state.pickups.keys()].map((key) =>
        unpackIndex(Number(key), of.state.config.get("gridWidth")!),
      ),
    ],
    grid: {
      width: of.state.config.get("gridWidth")!,
      height: of.state.config.get("gridHeight")!,
    },
  });
}

/** Laisse au serveur le temps d'un aller-retour et de quelques pas. */
const aWhile = () => new Promise((resolve) => setTimeout(resolve, 200));

let commands = 0;
const nextCommandId = () => `c${(commands += 1)}`;

const CELLS = [
  { x: 1, y: 1, familyId: "mushroom" },
  { x: 2, y: 1, familyId: "mushroom" },
];

/**
 * Un autre dessin, d'une seule cellule : il passe sous tout barème. Pas celui
 * des cartes qui remplissent une collection (`ownCard`) : il le remplacerait.
 */
const OTHER_CELLS = [{ x: 1, y: 1, familyId: "tree" }];

/** Demande une carte, et attend que le serveur en ait décidé. */
async function createCard(
  by: Seat,
  asked: Omit<ClientMessages["createCard"], "commandId" | "cells"> & {
    cells?: ClientMessages["createCard"]["cells"];
  } = {},
): Promise<ReceivedEvent> {
  const commandId = nextCommandId();
  by.send("createCard", { cells: CELLS, ...asked, commandId });
  return answerTo(by, commandId);
}

/** Ce que le serveur a répondu à cette commande. */
async function answerTo(by: Seat, commandId: string): Promise<ReceivedEvent> {
  const answered = (event: ReceivedEvent) =>
    "commandId" in event.payload && event.payload.commandId === commandId;
  await until(() => by.events.some(answered), `the answer to ${commandId}`);
  return by.events.find(answered)!;
}

/** Ce qu'a donné la garde de cette carte, une fois que le serveur l'a dit. */
async function saveResultOf(by: Seat, cardId: string) {
  const told = () =>
    by.events.flatMap((event) =>
      event.type === "cardSaved" && event.payload.cardId === cardId
        ? [event.payload.result]
        : [],
    );
  await until(() => told().length > 0, "the result of a save");
  return told()[0]!;
}

/** Identifiant de la carte que cette réponse annonce créée. */
function createdCardId(answer: ReceivedEvent): string {
  if (answer.type !== "cardCreated") {
    throw new Error(`the card was not created: ${JSON.stringify(answer)}`);
  }
  return answer.payload.cardId;
}

const handOf = (viewer: Seat, accountId = viewer.accountId) => [
  ...(viewer.state.players.get(accountId)?.hand ?? []),
];

const ownCardsOf = (viewer: Seat, accountId = viewer.accountId) => [
  ...(viewer.state.players.get(accountId)?.ownCards ?? []),
];

afterEach(async () => {
  await Promise.all(
    opened.splice(0).map((room) => room.leave().catch(() => undefined)),
  );
  await server?.stop();
  server = undefined;
});

describe("MatchRoom — accounts", () => {
  it("opens to a client signed in to an account", async () => {
    await serve(false);

    const { room } = await quickJoin();

    expect(room.roomId).toEqual(expect.any(String));
  });

  it.each([
    ["no token", async () => undefined],
    ["a token it did not sign", async () => "not-a-token"],
    [
      "the token of an account that does not exist",
      async (to: TestServer) =>
        to.services.auth.issueToken("00000000-0000-4000-8000-000000000000"),
    ],
  ])("stays closed to a client with %s", async (_label, forge) => {
    const to = await serve(false);
    const client = new Client(to.url);
    const token = await forge(to);
    if (token !== undefined) client.auth.token = token;

    await expect(client.joinOrCreate(MATCH_ROOM)).rejects.toThrow();
    await expect(client.create(MATCH_ROOM)).rejects.toThrow();
    // Ni la liste des lobbies.
    await expect(client.joinOrCreate(MATCH_LIST_ROOM)).rejects.toThrow();
  });

  it("does not let a stranger into a room someone else opened", async () => {
    const to = await serve(false);
    const host = await quickJoin();
    const stranger = new Client(to.url);

    await expect(stranger.joinById(host.room.roomId)).rejects.toThrow();

    await until(() => taken(host.status()) === 1, "the host alone in the room");
  });

  it("seats an account under its own name", async () => {
    await serve(false);
    const ada = await visitor("Ada");

    const a = await quickJoin(ada);
    await until(() => taken(a.status()) === 1, "the first seat");

    expect(a.status().seats[0]).toMatchObject({
      playerId: ada.accountId,
      label: "Ada",
    });
    expect(a.status().seats[1]).toMatchObject({
      playerId: "",
      occupied: false,
    });
  });

  it("gives an account one seat, however many times it comes", async () => {
    await serve(false);
    const ada = await visitor();
    const a = await quickJoin(ada);
    await until(() => taken(a.status()) === 1, "the first seat");

    await expect(join(a.room.roomId, {}, ada)).rejects.toThrow();
    await expect(
      join(a.room.roomId, {}, { ...ada, client: clientOf(ada.token) }),
    ).rejects.toThrow();

    await aWhile();
    expect(taken(a.status())).toBe(1);
    expect(a.closedWith).toBeNull();
  });
});

describe("MatchRoom — waiting", () => {
  it("seats its first client and waits for the others", async () => {
    await serve(false);

    const a = await quickJoin();
    await until(() => taken(a.status()) === 1, "the first seat");

    const status = a.status();
    expect(status.phase).toBe("waiting");
    expect(status.config).toEqual(DEFAULT_LOBBY_CONFIG);
    expect(status.seats).toHaveLength(seatCount(DEFAULT_LOBBY_CONFIG));
    expect(status.seats[0]).toMatchObject({ occupied: true, connected: true });
    // Aucune partie : ni joueur, ni pas.
    expect(a.state.players.size).toBe(0);
    expect(a.ticks).toEqual([]);
    expect(a.events).toEqual([]);
  });

  it("sends the next client to the room that waits", async () => {
    await serve(false);

    const a = await quickJoin();
    const b = await quickJoin();

    expect(b.room.roomId).toBe(a.room.roomId);
    await until(() => taken(a.status()) === 2, "the second seat");
    expect(a.status().phase).toBe("waiting");
  });

  it("frees the seat of a client that leaves", async () => {
    await serve(false);
    const a = await quickJoin();
    const b = await quickJoin();
    await until(() => taken(a.status()) === 2, "the second seat");

    await b.room.leave();
    await until(() => taken(a.status()) === 1, "the seat to be freed");

    const c = await quickJoin();
    expect(c.room.roomId).toBe(a.room.roomId);
    await until(() => taken(a.status()) === 2, "the seat to be taken again");
  });

  it("imposes the default configuration unless the server is in dev", async () => {
    await serve(false);

    const a = await create(SOLO);
    await until(() => taken(a.status()) === 1, "the first seat");

    expect(a.status().config).toEqual(DEFAULT_LOBBY_CONFIG);
    expect(a.status().phase).toBe("waiting");
  });

  it("refuses a command while no game runs", async () => {
    await serve(true);
    const a = await create(SOLO);
    await until(() => taken(a.status()) === 1, "the first seat");

    const answer = await createCard(a);

    expect(answer).toMatchObject({
      type: "commandRejected",
      payload: { code: "PLAYER_NOT_FOUND" satisfies ErrorCode },
    });
  });
});

describe("MatchRoom — choosing a seat", () => {
  it("seats a client where it asked", async () => {
    await serve(false);
    const a = await quickJoin();
    await until(() => taken(a.status()) === 1, "the first seat");
    const last = a.status().seats.length - 1;

    const b = await join(a.room.roomId, { seat: last });

    await until(() => taken(a.status()) === 2, "the second seat");
    expect(a.status().seats[last]).toMatchObject({
      occupied: true,
      playerId: b.accountId,
    });
  });

  it("refuses a seat that is taken or does not exist", async () => {
    await serve(false);
    const a = await quickJoin();
    await until(() => taken(a.status()) === 1, "the first seat");

    for (const wanted of [0, 99, -1, 1.5, "1", null]) {
      await expect(join(a.room.roomId, { seat: wanted })).rejects.toThrow();
    }

    await aWhile();
    expect(taken(a.status())).toBe(1);
  });

  it("lets a client change seat while the room waits", async () => {
    await serve(true);
    const a = await create({ ...DUEL, playersPerTeam: 2 });
    await until(() => taken(a.status()) === 1, "the first seat");

    a.send("takeSeat", { seat: 2 });

    await until(() => occupied(a.status())[2] === true, "the new seat");
    expect(occupied(a.status())).toEqual([false, false, true, false]);
    expect(a.status().seats[2]).toMatchObject({
      host: true,
      playerId: a.accountId,
    });
  });

  it("leaves a client where it is when the seat it asks for is taken", async () => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();
    await until(() => taken(a.status()) === 2, "a full room");

    b.send("takeSeat", { seat: 0 });
    await aWhile();

    expect(a.status().seats.map((place) => place.playerId)).toEqual([
      a.accountId,
      b.accountId,
    ]);
  });
});

describe("MatchRoom — launching", () => {
  it("keeps waiting when it is full, until its host launches", async () => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();
    await until(() => taken(b.status()) === 2, "a full room");

    await aWhile();

    expect(a.status().phase).toBe("waiting");
    expect(a.status().seats.map((place) => place.host)).toEqual([true, false]);
    expect(a.state.players.size).toBe(0);
  });

  it("ignores a launch asked by anyone but the host", async () => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();

    await launch(b);
    await aWhile();

    expect(a.status().phase).toBe("waiting");
    expect(b.closedWith).toBeNull();
  });

  it("ignores a launch while seats are free", async () => {
    await serve(true);
    const a = await create(DUEL);
    await until(() => taken(a.status()) === 1, "the first seat");

    a.send("startMatch", {});
    await aWhile();

    expect(a.status().phase).toBe("waiting");
    expect(a.ticks).toEqual([]);
  });

  it("starts once, however many times the host asks", async () => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();

    await launch(a);
    a.send("startMatch", {});
    await running(a, b);
    a.send("startMatch", {});
    await aWhile();

    // Une seule partie : ses pas ne repartent jamais de zéro.
    for (const { ticks } of [a, b]) {
      expect(ticks).toEqual([...ticks].sort((left, right) => left - right));
    }
    expect(a.state.players.size).toBe(2);
  });

  it("hands the launch over when its host leaves", async () => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();
    await until(() => taken(b.status()) === 2, "a full room");

    await a.room.leave();
    await until(() => taken(b.status()) === 1, "the seat to be freed");
    const c = await quickJoin();
    expect(c.room.roomId).toBe(b.room.roomId);
    await launch(b);

    await running(b, c);
  });
});

describe("MatchRoom — playing", () => {
  it("starts for the whole room when its host launches it", async () => {
    await serve(true);

    const a = await create(DUEL);
    const b = await quickJoin();
    await launch(a);
    await running(a, b);

    expect(b.room.roomId).toBe(a.room.roomId);
    for (const { state, status } of [a, b]) {
      expect(status().config).toEqual(DUEL);
      expect(state.clock.stepsPerSecond).toBe(
        HOSTED_SIMULATION_SPEED.initialSpeed,
      );
    }
  });

  it("starts with a spawn for each player, and the sacred trees of its lobby", async () => {
    await serve(true);
    const a = await create({ ...DUEL, sacredTreeCount: 4 });
    const b = await quickJoin();
    await launch(a);
    await running(a, b);

    for (const client of [a, b]) {
      const cells = cellsOf(client);
      const spawns = cells.filter(
        ({ essenceId }) => essenceId === SPAWN_FIXTURE.essenceId,
      );
      const trees = cells.filter(
        ({ essenceId }) => essenceId === SACRED_TREE_ESSENCE_ID,
      );
      // Un spawn par joueur, à lui ; les arbres ne sont à personne.
      expect(spawns.map(({ owner }) => owner).sort()).toEqual([0, 1]);
      expect(trees).toHaveLength(4);
      expect(trees.map(({ owner }) => owner)).toEqual(
        trees.map(() => NEUTRAL_OWNER_RANK),
      );
      expect(cells).toHaveLength(spawns.length + trees.length);
      expect(spawnOf(a)).not.toEqual(spawnOf(b));
    }
    // Personne n'a la carte Spawn : la partie a posé le sien à chacun.
    expect(handOf(a)).toEqual(DEFAULT_DECK);
    expect(a.state.winnerTeamId).toBe("");
    expect(a.state.players.get(a.accountId)!.points).toBe(0);
  });

  it("starts a race where its preset says: both spawns on a row, the tree at the far end", async () => {
    await serve(true);
    const preset = presetChoiceOf(RACE_PRESET);
    // Le preset décide de tout : rien de ce qui est demandé à côté ne compte.
    const a = await create({ ...SMALL, preset, teamCount: 4 });
    const b = await quickJoin();
    await launch(a);
    await running(a, b);

    expect(a.status().config).toEqual({
      ...DEFAULT_LOBBY_CONFIG,
      ...RACE_PRESET.settings,
      preset,
    });
    for (const client of [a, b]) {
      const placed = (essenceId: string) =>
        cellsOf(client)
          .filter((cell) => cell.essenceId === essenceId)
          .map(({ x, y }) => ({ x, y }))
          .sort((left, right) => left.x - right.x);
      expect(placed(SPAWN_FIXTURE.essenceId)).toEqual([
        { x: 10, y: 10 },
        { x: 20, y: 10 },
      ]);
      expect(placed(SACRED_TREE_ESSENCE_ID)).toEqual([{ x: 15, y: 90 }]);
    }
    // L'hôte, première place, part de la première séparation.
    expect(spawnOf(a)).toMatchObject({ x: 10, y: 10 });
    expect(spawnOf(b)).toMatchObject({ x: 20, y: 10 });
  });

  it("makes each account the player of its seat", async () => {
    await serve(true);
    const ada = await visitor("Ada");
    const bob = await visitor("Bob");

    const a = await create(DUEL, ada);
    const b = await quickJoin(bob);
    await launch(a);
    await running(a, b);

    const seats = a.status().seats;
    expect([...a.state.players.keys()]).toEqual([ada.accountId, bob.accountId]);
    for (const [index, account] of [ada, bob].entries()) {
      const player = a.state.players.get(account.accountId)!;
      expect(player.rank).toBe(index);
      expect(player.teamId).toBe(seats[index]!.teamId);
      expect(player.label).toBe(seats[index]!.label);
    }
    expect(a.state.players.get(ada.accountId)!.label).toBe("Ada");
  });

  it("shows a hand to its player only", async () => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();
    await launch(a);
    await running(a, b);
    await until(
      () => handOf(a).length > 0 && handOf(b).length > 0,
      "both hands",
    );

    expect(handOf(a, b.accountId)).toEqual([]);
    expect(handOf(b, a.accountId)).toEqual([]);
    // Ce que chacun sait de l'autre : combien de cartes il tient.
    expect(a.state.players.get(b.accountId)!.handCount).toBe(handOf(b).length);
  });

  it("lets the host of a one-seat lobby play alone", async () => {
    await serve(true);

    const a = await create(SOLO);
    await launch(a);
    await running(a);

    expect([...a.state.players.keys()]).toEqual([a.accountId]);
  });

  it("opens a new room for a client that arrives during a game", async () => {
    await serve(true);
    const a = await create(SOLO);
    await launch(a);
    await running(a);

    const b = await quickJoin();
    await until(() => taken(b.status()) === 1, "the first seat");

    expect(b.room.roomId).not.toBe(a.room.roomId);
    expect(b.status().phase).toBe("waiting");
  });

  it("keeps the players of a running game their own", async () => {
    await serve(true);
    const bob = await visitor("Bob");
    const a = await create(DUEL);
    const b = await quickJoin(bob);
    await launch(a);
    await running(a, b);
    const cardId = createdCardId(await createCard(b));
    await until(() => handOf(b).includes(cardId), "the card");
    const hand = handOf(b);

    await b.room.leave();
    await until(
      () => a.status().seats[1]!.connected === false,
      "the seat to show the leave",
    );

    // Sa place n'est pas libre : elle attend son joueur, et lui seul.
    expect(a.status().seats[1]).toMatchObject({
      occupied: true,
      playerId: bob.accountId,
    });
    await expect(join(a.room.roomId)).rejects.toThrow();
    await expect(join(a.room.roomId, { seat: 1 })).rejects.toThrow();

    const back = await join(a.room.roomId, {}, bob);
    await running(back);

    // Il retrouve son joueur là où il l'avait laissé.
    await until(() => handOf(back).length > 0, "the hand to come back");
    expect(handOf(back)).toEqual(hand);
    await until(() => a.status().seats[1]!.connected, "the seat to show it");
    expect(a.state.players.size).toBe(2);
  });
});

describe("MatchRoom — commands", () => {
  it("answers a command to its sender only", async () => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();
    await launch(a);
    await running(a, b);

    const cardId = createdCardId(await createCard(b));

    // La carte est publique, la main où elle arrive ne l'est pas.
    await until(
      () => [...a.state.createdCards].some((card) => card.id === cardId),
      "the created card",
    );
    await until(() => handOf(b).includes(cardId), "the card in its hand");
    expect(handOf(a)).not.toContain(cardId);
    expect(a.events).toEqual([]);
  });

  it("plays a card for the player of its sender", async () => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();
    await launch(a);
    await running(a, b);
    await until(() => handOf(b).length > 0, "a hand");
    const commandId = nextCommandId();
    const cardId = handOf(b)[0]!;
    const before = new Set(a.state.cells.keys());

    // Dans la portée de son spawn : c'est de là qu'il sème.
    b.send("playCard", {
      commandId,
      cardId,
      ...roomFor(b, cardId),
    });

    await until(() => b.events.length > 0, "the answer");
    expect(b.events[0]).toEqual({
      type: "cardPlayed",
      payload: { commandId, cardId },
    });
    await until(() => a.state.cells.size > before.size, "the cells");
    // Ses cellules sont à lui : par son rang, le second de la partie.
    const owners = new Set(
      [...a.state.cells.entries()]
        .filter(([key]) => !before.has(key))
        .map(([, cell]) => cell.owner),
    );
    expect([...owners]).toEqual([a.state.players.get(b.accountId)!.rank]);
  });

  it("places the waypoint of its sender, which the other players never learn", async () => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();
    await launch(a);
    await running(a, b);
    const waypointOf = (client: typeof a, accountId: string) =>
      client.state.players.get(accountId)!.waypoint ?? NO_WAYPOINT;
    const width = a.state.config.get("gridWidth")!;

    b.send("setWaypoint", {
      commandId: nextCommandId(),
      position: { x: 3, y: 2 },
    });
    await until(
      () => waypointOf(b, b.accountId) !== NO_WAYPOINT,
      "its waypoint",
    );
    expect(waypointOf(b, b.accountId)).toBe(packIndex(3, 2, width));

    // Un pas plus tard, l'autre joueur n'en sait toujours rien.
    a.send("setWaypoint", {
      commandId: nextCommandId(),
      position: { x: 1, y: 1 },
    });
    await until(
      () => waypointOf(a, a.accountId) !== NO_WAYPOINT,
      "the other waypoint",
    );
    expect(waypointOf(a, b.accountId)).toBe(NO_WAYPOINT);
    expect(waypointOf(b, a.accountId)).toBe(NO_WAYPOINT);

    const commandId = nextCommandId();
    b.send("setWaypoint", { commandId, position: { x: -1, y: 0 } });
    await until(() => b.rejections().length > 0, "the refusal");
    expect(b.rejections()).toEqual([{ commandId, code: "CELL_OUT_OF_BOUNDS" }]);

    b.send("setWaypoint", { commandId: nextCommandId(), position: null });
    await until(
      () => waypointOf(b, b.accountId) === NO_WAYPOINT,
      "the waypoint removed",
    );
  });

  it("refuses a card played away from the spawn of its player", async () => {
    await serve(true);
    const a = await create({ ...SOLO, gridWidth: 40, gridHeight: 40 });
    await launch(a);
    await running(a);
    await until(() => handOf(a).length > 0, "a hand");
    const spawn = spawnOf(a);
    const commandId = nextCommandId();

    // Le coin de la carte le plus loin de son spawn : hors de sa portée.
    a.send("playCard", {
      commandId,
      cardId: handOf(a)[0]!,
      x: spawn.x < 20 ? 34 : 2,
      y: spawn.y < 20 ? 34 : 2,
    });

    await until(() => a.rejections().length > 0, "the refusal");
    expect(a.rejections()).toEqual([{ commandId, code: "OUT_OF_SEED_RANGE" }]);
  });

  it("tells its sender why a command changed nothing", async () => {
    await serve(true);
    const a = await create(SOLO);
    await launch(a);
    await running(a);
    const commandId = nextCommandId();

    a.send("playCard", {
      commandId,
      cardId: "no-such-card",
      x: 0,
      y: 0,
    });

    await until(() => a.rejections().length > 0, "the refusal");
    expect(a.rejections()).toEqual([
      { commandId, code: "CARD_NOT_IN_HAND" satisfies ErrorCode },
    ]);
    expect(a.closedWith).toBeNull();
  });

  it("applies a tuning command on a dev server", async () => {
    await serve(true);
    const a = await create(SOLO);
    await launch(a);
    await running(a);
    expect(a.state.clock.stepsPerSecond).not.toBe(5);

    a.send("setSpeed", { commandId: nextCommandId(), stepsPerSecond: 5 });

    await until(() => a.state.clock.stepsPerSecond === 5, "the new speed");
    expect(a.rejections()).toEqual([]);
  });

  it("tells the whole room when the map is cleared", async () => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();
    await launch(a);
    await running(a, b);

    b.send("clearMap", { commandId: nextCommandId() });

    await until(
      () =>
        [a, b].every(({ events }) =>
          events.some((event) => event.type === "mapCleared"),
        ),
      "the news of the cleared map",
    );
  });

  it("gives and takes back the behavior cards a player asks for, theirs alone", async () => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();
    await launch(a);
    await running(a, b);
    const { id: cardId } = LOOT_CARDS[0]!;

    const signature = cardCopySignature({ modelId: cardId, capacity: 2 });
    const givenTo = (seat: Seat) =>
      handOf(seat).filter((id) => id.startsWith(signature));

    a.send("giveCard", { commandId: nextCommandId(), cardId, capacity: 2 });
    a.send("giveCard", { commandId: nextCommandId(), cardId, capacity: 2 });

    // Deux fois la même carte : deux exemplaires.
    await until(() => givenTo(a).length === 2, "the given cards");
    expect(givenTo(b)).toEqual([]);

    const [removed, kept] = givenTo(a);
    a.send("removeCard", { commandId: nextCommandId(), cardId: removed! });
    await until(() => givenTo(a).length === 1, "the removed card");
    expect(givenTo(a)).toEqual([kept]);
    expect(a.rejections()).toEqual([]);
  });

  it("refuses a tuning command otherwise", async () => {
    await serve(false);
    const seats: Seat[] = [];
    for (let index = 0; index < seatCount(DEFAULT_LOBBY_CONFIG); index += 1) {
      seats.push(await quickJoin());
    }
    const a = seats[0]!;
    await launch(a);
    await running(a);
    const speed = a.state.clock.stepsPerSecond;
    const commandId = nextCommandId();

    const giveId = nextCommandId();
    const { id: givenCard } = LOOT_CARDS[0]!;

    a.send("setSpeed", { commandId, stepsPerSecond: 5 });
    a.send("giveCard", { commandId: giveId, cardId: givenCard, capacity: 1 });
    const removeId = nextCommandId();
    const hand = handOf(a);
    a.send("removeCard", { commandId: removeId, cardId: hand[0]! });
    // Une commande valide passe après elle : le refus n'est pas un retard.
    const created = await createCard(a);

    expect(created.type).toBe("cardCreated");
    expect(a.rejections()).toEqual([
      { commandId, code: "NOT_ALLOWED" satisfies ErrorCode },
      { commandId: giveId, code: "NOT_ALLOWED" satisfies ErrorCode },
      { commandId: removeId, code: "NOT_ALLOWED" satisfies ErrorCode },
    ]);
    expect(handOf(a)).toEqual(expect.arrayContaining(hand));
    expect(handOf(a).some((id) => id.startsWith(givenCard))).toBe(false);
    expect(a.state.clock.stepsPerSecond).toBe(speed);
  });

  it.each([
    ["a command without its id", "playCard", { cardId: "spawn", x: 0, y: 0 }],
    [
      "a speed that is not a number",
      "setSpeed",
      { commandId: "c", stepsPerSecond: "fast" },
    ],
    ["a seat that is not a rank", "takeSeat", { seat: "first" }],
    ["no payload at all", "createCard", undefined],
  ])("disconnects a client that sends %s", async (_label, type, payload) => {
    await serve(true);
    const a = await create(DUEL);
    const b = await quickJoin();
    await launch(a);
    await running(a, b);
    // Le SDK reviendrait tout seul : ce client-là ne doit pas revenir.
    b.room.reconnection.enabled = false;

    b.sendRaw(type, payload);

    await until(() => b.closedWith !== null, "the client to be closed");
    expect(b.closedWith).toBe(CLOSED_WITH_ERROR);
    // La partie continue pour les autres.
    const tick = a.state.tick;
    await until(() => a.state.tick > tick, "the game to go on");
  });
});

describe("MatchRoom — deck and collection", () => {
  const ownCard = (id: string): CollectionCard => ({
    id,
    label: id,
    drawings: { square: [{ x: 0, y: 0, familyId: "flora" }] },
  });
  const kept = (accountId: string) =>
    server!.services.collection.list(accountId);
  /** Remplit la collection d'un compte, à `room` cartes près. */
  async function fill(accountId: string, room: number): Promise<void> {
    for (let index = 0; index < COLLECTION_SIZE - room; index += 1) {
      await server!.services.collection.add(
        accountId,
        ownCard(`custom:filler-${accountId}-${index}`),
      );
    }
  }
  /** Une création dont le moteur ne veut pas : aucune cellule. */
  async function createNothing(by: Seat): Promise<ErrorCode> {
    const commandId = nextCommandId();
    by.send("createCard", { commandId, cells: [] });
    await until(
      () => by.rejections().some((refusal) => refusal.commandId === commandId),
      "the refusal of an empty card",
    );
    return by.rejections().find((refusal) => refusal.commandId === commandId)!
      .code;
  }

  it("deals the default deck to an account that never composed one", async () => {
    await serve(true);
    const a = await create(SOLO);
    await launch(a);
    await running(a);

    await until(() => handOf(a).length > 0, "a hand");
    expect(handOf(a)).toEqual(DEFAULT_DECK);
  });

  it("deals each player the deck of their account, created cards included", async () => {
    await serve(true);
    const [ada, eve] = [await visitor("Ada"), await visitor("Eve")];
    const own = ownCard("custom:ada-1");
    await server!.services.collection.add(ada.accountId, own);
    await server!.services.collection.add(
      ada.accountId,
      ownCard("custom:ada-aside"),
    );
    const deck = [BUILT_IN_CARDS[2]!.id, own.id, DEFAULT_DECK[0]!];
    await server!.services.decks.save(ada.accountId, deck);
    const a = await create(DUEL, ada);
    const b = await quickJoin(eve);
    await launch(a);
    await running(a, b);

    await until(() => handOf(a).length > 0 && handOf(b).length > 0, "hands");
    expect(handOf(a)).toEqual(deck);
    expect(handOf(b)).toEqual(DEFAULT_DECK);
    // La partie connaît la carte créée du deck, et elle seule : son autre
    // carte est restée dans sa collection.
    expect([...b.state.createdCards].map(({ id }) => id)).toEqual([own.id]);
  });

  it("plays the deck as it was when the player took their seat", async () => {
    await serve(true);
    const ada = await visitor();
    const a = await create(SOLO, ada);
    await until(() => taken(a.status()) === 1, "the seat");

    // Composé ailleurs pendant l'attente : ce sera pour la partie suivante.
    await server!.services.decks.save(ada.accountId, [BUILT_IN_CARDS[2]!.id]);
    await launch(a);
    await running(a);

    await until(() => handOf(a).length > 0, "a hand");
    expect(handOf(a)).toEqual(DEFAULT_DECK);
  });

  it("keeps a created card in its game only, unless its author asks to save it", async () => {
    await serve(true);
    const a = await create(SOLO);
    await launch(a);
    await running(a);

    const first = createdCardId(await createCard(a));
    const second = createdCardId(await createCard(a, { save: true }));

    await until(() => handOf(a).includes(second), "the cards in hand");
    const drafts = [...a.state.createdCards].map(({ id, label }) => ({
      id,
      label,
    }));
    expect(drafts).toEqual([
      { id: first, label: "Custom 1" },
      { id: second, label: "Custom 2" },
    ]);
    expect(ownCardsOf(a)).toEqual([first, second]);
    expect(await saveResultOf(a, second)).toBe("saved");
    expect(await kept(a.accountId)).toEqual([
      { id: second, label: "Custom 2", drawings: { square: CELLS } },
    ]);
    expect(a.events.filter(({ type }) => type === "cardSaved")).toHaveLength(1);
  });

  it("saves a created card for its author only, and names it after their collection", async () => {
    await serve(true);
    const [ada, eve] = [await visitor("Ada"), await visitor("Eve")];
    await fill(eve.accountId, COLLECTION_SIZE - 2);
    const a = await create(DUEL, ada);
    const b = await quickJoin(eve);
    await launch(a);
    await running(a, b);

    const cardId = createdCardId(await createCard(b, { save: true }));

    expect(await saveResultOf(b, cardId)).toBe("saved");
    expect((await kept(eve.accountId)).at(-1)).toEqual({
      id: cardId,
      label: "Custom 3",
      drawings: { square: CELLS },
    });
    expect(await kept(ada.accountId)).toEqual([]);
    // Ni sa main ni ce qu'il en fait ne se voient d'un autre joueur.
    expect(ownCardsOf(a, eve.accountId)).toEqual([]);
    expect(a.events.some(({ type }) => type === "cardSaved")).toBe(false);
  });

  it("creates without limit, and tells the author when a full collection kept nothing", async () => {
    await serve(true);
    const ada = await visitor();
    await fill(ada.accountId, 0);
    const a = await create(SOLO, ada);
    await launch(a);
    await running(a);

    const unsaved = createdCardId(await createCard(a));
    const refused = createdCardId(
      await createCard(a, { cells: OTHER_CELLS, save: true }),
    );

    expect(await saveResultOf(a, refused)).toBe("full");
    await until(() => handOf(a).includes(refused), "the cards in hand");
    expect(handOf(a)).toEqual([...DEFAULT_DECK, unsaved, refused]);
    const collection = await kept(ada.accountId);
    expect(collection).toHaveLength(COLLECTION_SIZE);
    expect(collection.map(({ id }) => id)).not.toContain(refused);
  });

  it("replaces in the hand a card created in this game, under its name", async () => {
    await serve(true);
    const a = await create(SOLO);
    await launch(a);
    await running(a);
    const first = createdCardId(await createCard(a));
    const second = createdCardId(await createCard(a));

    // Une création refusée par le jeu ne prend pas de numéro non plus.
    expect(await createNothing(a)).toBe("CARD_NO_CELL" satisfies ErrorCode);
    const replacement = createdCardId(
      await createCard(a, { cells: OTHER_CELLS, editedCardId: first }),
    );
    const third = createdCardId(await createCard(a));

    await until(() => handOf(a).includes(third), "the cards in hand");
    expect(handOf(a)).toEqual([...DEFAULT_DECK, replacement, second, third]);
    expect(ownCardsOf(a)).toEqual([second, replacement, third]);
    const labels = new Map(
      [...a.state.createdCards].map(({ id, label }) => [id, label]),
    );
    expect(labels.get(replacement)).toBe("Custom 1");
    expect(labels.get(third)).toBe("Custom 3");
    // L'ancienne version n'est plus en main.
    expect(
      (await createCard(a, { editedCardId: first })).payload,
    ).toMatchObject({ code: "CARD_NOT_IN_HAND" satisfies ErrorCode });
  });

  it("adds a copy of a card the player came with, and saving it replaces the kept version", async () => {
    await serve(true);
    const ada = await visitor();
    const own = ownCard("custom:ada-1");
    const aside = ownCard("custom:ada-aside");
    await server!.services.collection.add(ada.accountId, own);
    await server!.services.collection.add(ada.accountId, {
      ...aside,
      drawings: { square: CELLS },
    });
    await server!.services.decks.save(ada.accountId, [own.id]);
    const a = await create(SOLO, ada);
    await launch(a);
    await running(a);
    await until(() => handOf(a).length > 0, "a hand");

    const copy = createdCardId(
      await createCard(a, {
        cells: OTHER_CELLS,
        editedCardId: own.id,
        save: true,
      }),
    );

    expect(await saveResultOf(a, copy)).toBe("saved");
    await until(() => handOf(a).includes(copy), "the copy in hand");
    // La carte d'origine reste en main, verrouillée ; la copie s'y ajoute.
    expect(handOf(a)).toEqual([own.id, copy]);
    expect(ownCardsOf(a)).toEqual([copy]);
    // La version gardée garde son identifiant et son nom : son deck la joue
    // sous son nouveau dessin.
    expect(await kept(ada.accountId)).toEqual([
      { id: own.id, label: own.label, drawings: { square: OTHER_CELLS } },
      { ...aside, drawings: { square: CELLS } },
    ]);
  });

  it("deals a game on another grid only the cards drawn for it, and saves a drawing under its grid", async () => {
    await serve(true);
    const ada = await visitor();
    const onSquare = {
      ...ownCard("custom:ada-square"),
      drawings: { square: CELLS },
    };
    // Un dessin à elle : ni `CELLS` ni `OTHER_CELLS`, que la partie garde.
    const onHex = {
      ...ownCard("custom:ada-hex"),
      drawings: {
        hex: [
          { x: 0, y: 0, familyId: "flora" },
          { x: 1, y: 0, familyId: "flora" },
        ],
      },
    };
    // Une seule cellule : le dessin vaut sur toute grille.
    const oneCell = ownCard("custom:ada-one");
    for (const card of [onSquare, onHex, oneCell]) {
      await server!.services.collection.add(ada.accountId, card);
    }
    await server!.services.decks.save(ada.accountId, [
      onSquare.id,
      onHex.id,
      oneCell.id,
      DEFAULT_DECK[0]!,
    ]);
    const a = await create({ ...SOLO, gridKind: gridKindChoiceOf("hex") }, ada);
    await launch(a);
    await running(a);
    await until(() => handOf(a).length > 0, "a hand");

    expect(handOf(a)).toEqual([onHex.id, oneCell.id, DEFAULT_DECK[0]]);
    expect([...a.state.createdCards].map(({ id }) => id)).toEqual([
      onHex.id,
      oneCell.id,
    ]);

    // Une nouvelle version de la carte d'une cellule, dessinée ici.
    const next = createdCardId(
      await createCard(a, { editedCardId: oneCell.id, save: true }),
    );
    const fresh = createdCardId(
      await createCard(a, { cells: OTHER_CELLS, save: true }),
    );

    expect(await saveResultOf(a, next)).toBe("saved");
    expect(await saveResultOf(a, fresh)).toBe("saved");
    expect(await kept(ada.accountId)).toEqual([
      onSquare,
      onHex,
      { ...oneCell, drawings: { ...oneCell.drawings, hex: CELLS } },
      { id: fresh, label: "Custom 5", drawings: { hex: OTHER_CELLS } },
    ]);
  });

  it("deals the default deck to a player whose deck has no card for the grid of the game", async () => {
    await serve(true);
    const ada = await visitor();
    const onSquare = {
      ...ownCard("custom:ada-square"),
      drawings: { square: CELLS },
    };
    await server!.services.collection.add(ada.accountId, onSquare);
    await server!.services.decks.save(ada.accountId, [onSquare.id]);
    const a = await create({ ...SOLO, gridKind: gridKindChoiceOf("hex") }, ada);
    await launch(a);
    await running(a);
    await until(() => handOf(a).length > 0, "a hand");

    expect(handOf(a)).toEqual(DEFAULT_DECK);
    expect([...a.state.createdCards]).toEqual([]);
  });

  it("saves the next version of a card over the one it kept", async () => {
    await serve(true);
    const a = await create(SOLO);
    await launch(a);
    await running(a);
    const first = createdCardId(await createCard(a, { save: true }));
    expect(await saveResultOf(a, first)).toBe("saved");

    const next = createdCardId(
      await createCard(a, {
        cells: OTHER_CELLS,
        editedCardId: first,
        save: true,
      }),
    );

    expect(await saveResultOf(a, next)).toBe("saved");
    expect(await kept(a.accountId)).toEqual([
      { id: first, label: "Custom 1", drawings: { square: OTHER_CELLS } },
    ]);
  });

  it("discards a card created in this game, and none the player came with", async () => {
    await serve(true);
    const a = await create(SOLO);
    await launch(a);
    await running(a);
    const cardId = createdCardId(await createCard(a, { save: true }));
    expect(await saveResultOf(a, cardId)).toBe("saved");
    await until(() => handOf(a).includes(cardId), "the card in hand");

    const locked = nextCommandId();
    a.send("discardCard", { commandId: locked, cardId: DEFAULT_DECK[0]! });
    const discarded = nextCommandId();
    a.send("discardCard", { commandId: discarded, cardId });

    expect((await answerTo(a, locked)).payload).toMatchObject({
      code: "CARD_LOCKED" satisfies ErrorCode,
    });
    await until(() => !handOf(a).includes(cardId), "the card out of the hand");
    expect(handOf(a)).toEqual(DEFAULT_DECK);
    expect(ownCardsOf(a)).toEqual([]);
    // Ce qui est gardé le reste : seule la main de cette partie change.
    expect((await kept(a.accountId)).map(({ id }) => id)).toEqual([cardId]);
  });

  it("goes on with the game when the card cannot be kept", async () => {
    await serve(true);
    const a = await create(SOLO);
    await launch(a);
    await running(a);
    server!.services.collection.save = async () => {
      throw new Error("the database is away");
    };

    const cardId = createdCardId(await createCard(a, { save: true }));

    expect(await saveResultOf(a, cardId)).toBe("unavailable");
    await until(() => handOf(a).includes(cardId), "the card in hand");
    const tick = a.state.tick;
    await until(() => a.state.tick > tick + 2, "the game to go on");
  });

  it("refuses an account whose cards cannot be read", async () => {
    await serve(true);
    const ada = await visitor();
    server!.services.decks.find = async () => {
      throw new Error("the database is away");
    };

    await expect(
      ada.client.create(MATCH_ROOM, { config: SOLO }),
    ).rejects.toThrow();
  });
});

describe("MatchRoom — reconnection", () => {
  it("keeps the session of a client that drops during a game", async () => {
    await serve(true);
    const ada = await visitor();
    const a = await create(DUEL, ada);
    const b = await quickJoin();
    await launch(a);
    await running(a, b);
    await until(() => handOf(a).length > 0, "a hand");
    const hand = handOf(a);
    const seatOfA = () => b.status().seats[0]!;
    // Le SDK reviendrait tout seul : ici le test décide du moment.
    a.room.reconnection.enabled = false;
    const token = a.room.reconnectionToken;

    server!.drop(a.room.roomId, a.room.sessionId);
    await until(() => !seatOfA().connected, "the seat to show the drop");
    expect(seatOfA().occupied).toBe(true);

    const back = seat(await ada.client.reconnect(token), ada.accountId);
    await running(back);

    await until(() => handOf(back).length > 0, "the hand to come back");
    expect(handOf(back)).toEqual(hand);
    await until(() => seatOfA().connected, "the seat to show the return");
    // Il commande toujours son joueur.
    expect((await createCard(back)).type).toBe("cardCreated");
  });
});
