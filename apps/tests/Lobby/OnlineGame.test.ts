import { afterEach, describe, expect, it, vi } from "vitest";
import { AppFlow, type AppScreen } from "@/client/code/App/AppFlow";
import { GameClient } from "@/client/code/App/GameClient";
import { FakePlatform } from "@/client/code/Core/Runtime/FakePlatform";
import {
  connectColyseus,
  memoryReconnectionStore,
  type ColyseusConnection,
  type LobbySession,
  type ReconnectionStore,
} from "@/client/code/Lobby/main";
import {
  WaypointExtractionResource,
  WaypointsResource,
} from "@/client/code/Map/main";
import { appliedTick, type GameSession } from "@/client/code/Net/main";
import {
  startTestServer,
  type TestServer,
} from "@/server/src/rooms/Testing/testServer";
import {
  DEFAULT_LOBBY_CONFIG,
  seatCount,
  type LobbyConfig,
} from "@/shared/content/lobbyConfig";
import {
  readyToStart,
  seatIndexOf,
  type LobbyView,
} from "@/shared/content/lobby";
import { SACRED_TREE_FIXTURE, SPAWN_FIXTURE } from "@/shared/content/fixtures";
import { unpackIndex, type CellOffset } from "@/shared/content/map/grid";
import { cardFootprint, roomForCard } from "@/shared/content/Testing/cardRoom";
import { lifeSequenceOf } from "@/shared/content/lives";
import type { ErrorCode } from "@/shared/contracts/errors";
import {
  createCell,
  dropSpore,
  indexOf,
  insertCell,
  removeSpore,
} from "@/server/src/engine/board/board";
import { waypointOf } from "@/server/src/engine/board/waypoints";
import type { MatchState } from "@/server/src/engine/types";
import { CELL_ATTRIBUTE_PRECISION } from "@/shared/schema/MatchSchema";
import type { CellRecord } from "@/client/code/Core/Contracts/Cell.contract";
import type { GameCommand, GameFact } from "@/client/code/Net/main";
import {
  matchStateOf,
  worldStateOf,
  type ComparableGame,
} from "../Net/worldState";

// Un test de règles : ses propres cartes et son propre barème.
vi.mock(
  "@/shared/content/cards/CardCostTable",
  () => import("@/shared/content/Testing/ruleCardCosts"),
);
vi.mock("@/shared/content/cards/Card.catalog", async (original) =>
  (await import("@/shared/content/Testing/ruleCards")).withRuleCards(
    await original(),
  ),
);

const SMALL = { ...DEFAULT_LOBBY_CONFIG, gridWidth: 12, gridHeight: 12 };
const SOLO: LobbyConfig = { ...SMALL, teamCount: 1, playersPerTeam: 1 };
const DUEL: LobbyConfig = { ...SMALL, teamCount: 2, playersPerTeam: 1 };
/** Fixtures qu'une partie de ces réglages pose au lancement, par essence. */
const startingFixtures = (config: LobbyConfig) =>
  [
    ...Array.from({ length: seatCount(config) }, () => SPAWN_FIXTURE.essenceId),
    ...Array.from(
      { length: config.sacredTreeCount },
      () => SACRED_TREE_FIXTURE.essenceId,
    ),
  ].sort();
const CELLS = [
  { x: 1, y: 1, familyId: "mushroom" },
  { x: 2, y: 1, familyId: "mushroom" },
];

const birth = (
  playerId: string,
  cardId: string,
  x: number,
  y: number,
): GameCommand => ({
  kind: "play-card",
  playerId,
  cardId,
  origin: { x, y },
  rotation: 0,
});

/** Le spawn que la partie a posé pour ce joueur. */
const spawnOf = (match: MatchState, playerId: string) =>
  [...match.board.cells.values()].find(
    (cell) =>
      cell.playerId === playerId && cell.essenceId === SPAWN_FIXTURE.essenceId,
  );

/**
 * De quoi jouer des cartes dans une partie dont les fixtures sont posées au
 * hasard : chaque carte va près du spawn de son joueur, sur des cases
 * libres, sans mordre sur celles des cartes déjà demandées.
 */
function cardPlanner(match: () => MatchState) {
  const reserved: CellOffset[] = [];
  return (playerId: string, cardId: string): GameCommand => {
    const { board, loots } = match();
    // Un pickup sous une carte donnerait une carte de plus que demandé.
    const pickups = [...loots.pickups.keys()].map((index) =>
      unpackIndex(index, board.width),
    );
    const near = spawnOf(match(), playerId);
    if (!near) throw new Error(`no spawn for ${playerId}`);
    const origin = roomForCard(cardId, {
      near,
      taken: [...board.cells.values(), ...pickups, ...reserved],
      grid: board,
    });
    reserved.push(...cardFootprint(cardId, origin));
    return birth(playerId, cardId, origin.x, origin.y);
  };
}

const ATTRIBUTES = ["life", "maximumLife", "reproductionPoints"] as const;
const withoutAttributes = (cell: CellRecord) =>
  Object.fromEntries(
    Object.entries(cell).filter(
      ([field]) => !(ATTRIBUTES as ReadonlyArray<string>).includes(field),
    ),
  );

/**
 * Temps qu'une room doit avoir tenu pour que le SDK s'y reconnecte seul
 * (`reconnection.minUptime`, 5 s), plus une marge.
 */
const SDK_MIN_UPTIME_MS = 5_300;
/**
 * Rangées d'une carte de 40 de large à remplir pour que l'état d'une partie
 * tienne dans plusieurs tampons de l'encodeur : un millier de cellules.
 */
const BIG_GAME_ROWS = 25;

let server: TestServer | undefined;
const cleanups: (() => unknown)[] = [];

async function serve(): Promise<TestServer> {
  server = await startTestServer({ dev: true });
  return server;
}

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  await server?.stop();
  server = undefined;
});

async function until(condition: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 4000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

let players = 0;

/**
 * Un client de ce serveur, connecté à un compte qu'il vient d'ouvrir : chaque
 * appel est un autre joueur.
 */
async function signedIn(
  url: string,
  store?: ReconnectionStore,
): Promise<ColyseusConnection> {
  const connection = connectColyseus(url, store);
  players += 1;
  const outcome = await connection.accounts.register({
    email: `player-${players}@life.test`,
    password: "a password",
    displayName: `Player ${players}`,
  });
  if (!outcome.ok) throw new Error(`sign-up refused: ${outcome.issue}`);
  return connection;
}

/** Le matchmaker d'un nouveau joueur de ce serveur. */
const newPlayer = async (url: string, store?: ReconnectionStore) =>
  (await signedIn(url, store)).matchmaker;

function track(lobby: LobbySession): LobbySession {
  cleanups.push(() => lobby.leave().catch(() => undefined));
  return lobby;
}

/** Entre dans le premier lobby de la liste, à sa première place libre. */
async function joinFirst(url: string): Promise<LobbySession> {
  const matchmaker = await newPlayer(url);
  const directory = await matchmaker.browse();
  await until(() => directory.lobbies.length > 0, "a listed lobby");
  const [{ roomId, seats }] = directory.lobbies as [LobbyView];
  await directory.leave();
  const free = seats.findIndex((seat) => !seat.occupied);
  return track(await matchmaker.join(roomId, free));
}

/** Lance la partie de cette salle, une fois toutes ses places prises. */
async function launch(host: LobbySession): Promise<void> {
  await until(
    () => host.membership !== null && readyToStart(host.membership.view),
    "a full room",
  );
  host.launch();
}

/** La session de jeu d'une salle, dès que sa partie démarre. */
async function started(lobby: LobbySession): Promise<GameSession> {
  let session: GameSession | undefined;
  lobby.onStart((value) => (session = value));
  await until(() => session !== undefined, "the game to start");
  return session!;
}

/** Un client sans écran sur cette session. */
function play(session: GameSession): GameClient {
  const client = new GameClient(new FakePlatform(), {}, session);
  cleanups.push(() => client.destroy());
  return client;
}

const tickOf = (client: GameClient) => appliedTick(client.runtime.world);

describe("lobby list", () => {
  it("follows each lobby: its seats, its game, its end", async () => {
    const { url } = await serve();
    const watcher = await (await newPlayer(url)).browse();
    cleanups.push(() => watcher.leave());
    expect(watcher.lobbies).toEqual([]);
    const listed = () => watcher.lobbies[0];
    const taken = () =>
      listed()?.seats.filter((seat) => seat.occupied).length ?? 0;

    const a = track(await (await newPlayer(url)).create(DUEL));
    await until(() => taken() === 1, "the lobby to be listed");
    expect(listed()).toMatchObject({ phase: "waiting", config: DUEL });

    const b = await joinFirst(url);
    await until(() => taken() === 2, "the second player to be listed");
    await launch(a);
    await until(() => listed()?.phase === "playing", "the game to be listed");

    // En partie, la place de qui s'en va reste la sienne : elle l'attend.
    await b.leave();
    await until(
      () => listed()?.seats[1]?.connected === false,
      "the absent player to be listed",
    );
    expect(taken()).toBe(2);
    expect(listed()?.phase).toBe("playing");

    await a.leave();
    await until(() => watcher.lobbies.length === 0, "the lobby to go away");
  });

  it("gives a seat to the first who asks", async () => {
    const { url } = await serve();
    const matchmaker = await newPlayer(url);
    const a = track(await matchmaker.create({ ...DUEL, playersPerTeam: 2 }));
    await until(() => a.membership !== null, "the room");
    const { roomId } = a.membership!.view;
    const wanted = 3;

    const results = await Promise.allSettled([
      newPlayer(url).then((other) => other.join(roomId, wanted)),
      newPlayer(url).then((other) => other.join(roomId, wanted)),
    ]);

    const seated = results.flatMap((result) =>
      result.status === "fulfilled" ? [track(result.value)] : [],
    );
    expect(seated).toHaveLength(1);
    const [winner] = seated;
    await until(
      () =>
        winner!.membership !== null &&
        seatIndexOf(winner!.membership.view, winner!.membership.playerId) ===
          wanted,
      "the chosen seat",
    );
  });
});

describe("online game", () => {
  it("tells a client its seat while the room waits", async () => {
    const { url } = await serve();
    const connection = await signedIn(url);
    const account = await connection.accounts.restore();

    const lobby = track(
      await connection.matchmaker.create(DEFAULT_LOBBY_CONFIG),
    );
    await until(() => lobby.membership !== null, "the state of the room");

    const { view, playerId } = lobby.membership!;
    // Son joueur, c'est son compte ; sa place porte son pseudo.
    expect(playerId).toBe(account!.id);
    expect(view.phase).toBe("waiting");
    expect(view.config).toEqual(DEFAULT_LOBBY_CONFIG);
    expect(view.seats).toHaveLength(seatCount(DEFAULT_LOBBY_CONFIG));
    expect(view.seats.filter((seat) => seat.occupied)).toEqual([
      expect.objectContaining({
        playerId,
        label: account!.displayName,
        connected: true,
        host: true,
      }),
    ]);
  });

  it("gives two clients the game the server runs", async () => {
    const { url, matchOf } = await serve();
    // Assez de place pour que deux équipes poussent côte à côte. Il faudrait
    // tenir tous les sacred-trees pour gagner : la partie ne finit pas ici.
    const config: LobbyConfig = {
      ...DUEL,
      gridWidth: 20,
      gridHeight: 15,
      sacredTreesToWin: DUEL.sacredTreeCount,
    };
    const fixtures = startingFixtures(config);
    const a = track(await (await newPlayer(url)).create(config));
    const b = await joinFirst(url);
    await launch(a);
    const [sessionA, sessionB] = await Promise.all([started(a), started(b)]);
    const [clientA, clientB] = [play(sessionA), play(sessionB)];
    const [playerA] = sessionA.welcome.controlledPlayers;
    const [playerB] = sessionB.welcome.controlledPlayers;
    const roomId = a.membership!.view.roomId;
    const frame = () => {
      clientA.frame(16);
      clientB.frame(16);
      return true;
    };
    const shown = (client: GameClient) => worldStateOf(client.runtime.world);

    expect(new Set([playerA, playerB]).size).toBe(2);
    expect([playerA, playerB]).toEqual(
      a.membership!.view.seats.map((seat) => seat.playerId),
    );

    // Une partie qui bouge : vite, une carte créée, des cellules qui vivent.
    sessionA.send({ kind: "set-speed", stepsPerSecond: 20 });
    sessionA.send({ kind: "create-card", playerId: playerA!, cells: CELLS });
    // La partie commence avec ses fixtures : un spawn par joueur, et les
    // sacred-trees, qui ne sont à personne.
    await until(
      () => frame() && shown(clientA).cells.length === fixtures.length,
      "the starting fixtures",
    );
    expect(
      shown(clientA)
        .cells.map(({ essenceId }) => essenceId)
        .sort(),
    ).toEqual(fixtures);
    // Chacun sème dans la portée de son spawn.
    const place = cardPlanner(() => matchOf(roomId)!);
    sessionA.send(place(playerA!, "flora:flora-birth"));
    sessionB.send(place(playerB!, "mushroom:mushroom-birth"));
    // Adultes, les arbres refroidissent leurs voisines : des modificateurs.
    sessionB.send(place(playerB!, "tree:tree-birth"));
    await until(
      () =>
        frame() &&
        shown(clientA).cells.length > fixtures.length + 6 &&
        shown(clientA).modifiers.length > 0,
      "a living game on the first client",
    );
    const cycle = shown(clientA).clock.cycle;
    await until(
      () => frame() && shown(clientA).clock.cycle > cycle + 10,
      "a few cycles",
    );

    /** Arrête la partie, puis attend que chacun montre où elle en est. */
    const settle = async (session: GameSession) => {
      session.send({ kind: "set-speed", stepsPerSecond: 0 });
      await until(
        () => frame() && matchOf(roomId)!.clock.stepsPerSecond === 0,
        "the game to stop",
      );
      const reached = matchOf(roomId)!.tick + 2;
      await until(
        () =>
          frame() && tickOf(clientA) >= reached && tickOf(clientB) >= reached,
        "both clients up to date",
      );
      return matchStateOf(matchOf(roomId)!);
    };
    /** Chaque client montre la partie du serveur. */
    const expectShown = (served: ComparableGame) => {
      for (const [client, player] of [
        [clientA, playerA!],
        [clientB, playerB!],
      ] as const) {
        const world = shown(client);
        // Un client ne reçoit que sa main ; les attributs d'une cellule
        // voyagent au dix-millième.
        expect({
          ...world,
          hands: { [player]: world.hands[player] },
          cells: world.cells.map(withoutAttributes),
        }).toEqual({
          ...served,
          hands: { [player]: served.hands[player] },
          cells: served.cells.map(withoutAttributes),
        });
        world.cells.forEach((cell, index) => {
          for (const attribute of ATTRIBUTES) {
            expect(
              Math.abs(cell[attribute] - served.cells[index]![attribute]),
            ).toBeLessThanOrEqual(CELL_ATTRIBUTE_PRECISION);
          }
        });
      }
    };

    const lively = await settle(sessionB);
    expect(lively.cells.length).toBeGreaterThan(fixtures.length + 6);
    expect(lively.modifiers.length).toBeGreaterThan(0);
    expect(lively.createdCards).toHaveLength(1);
    expectShown(lively);

    // Puis tout disparaît d'un coup : il ne reste chez les clients que les
    // fixtures, reposées comme au lancement.
    const lastLife = matchOf(roomId)!.board.lifeSequence;
    sessionA.send({ kind: "clear-map" });
    await until(
      () =>
        frame() &&
        [...matchOf(roomId)!.board.cells.values()].every(
          ({ lifeId }) => lifeSequenceOf(lifeId) > lastLife,
        ),
      "the map to be cleared",
    );
    const cleared = await settle(sessionA);
    expect(cleared.cells.map(({ essenceId }) => essenceId).sort()).toEqual(
      fixtures,
    );
    expect(cleared.modifiers).toEqual([]);
    expectShown(cleared);
  });

  it("shows every client the spores of the server: dropped, replaced, gone", async () => {
    const { url, matchOf } = await serve();
    const a = track(await (await newPlayer(url)).create(DUEL));
    const b = await joinFirst(url);
    await launch(a);
    const [sessionA, sessionB] = await Promise.all([started(a), started(b)]);
    const clients = [play(sessionA), play(sessionB)];
    const match = () => matchOf(a.membership!.view.roomId)!;
    /** Chaque client montre les spores que le serveur tient, et eux seuls. */
    const shownByAll = (what: string) =>
      until(() => {
        const served = matchStateOf(match()).spores;
        return clients.every((client) => {
          client.frame(16);
          const shown = worldStateOf(client.runtime.world).spores;
          return JSON.stringify(shown) === JSON.stringify(served);
        });
      }, what);
    const ownerOf = (session: GameSession) => {
      const { id, teamId } = match().players.get(
        session.welcome.controlledPlayers[0]!,
      )!;
      return { playerId: id, teamId };
    };
    await until(
      () => clients.every((client) => (client.frame(16), tickOf(client) > 0)),
      "the game on every client",
    );

    // Trois cases libres de la carte que le serveur tient.
    const { board } = match();
    const free: CellOffset[] = [];
    for (let y = 0; y < board.height && free.length < 3; y++) {
      for (let x = 0; x < board.width && free.length < 3; x++) {
        if (!board.cells.has(indexOf(board, x, y))) free.push({ x, y });
      }
    }
    const [first, second, third] = free as [CellOffset, CellOffset, CellOffset];

    // Déposés chez le serveur : ils arrivent à chacun, à qui ils sont.
    dropSpore(board, first.x, first.y, ownerOf(sessionA));
    dropSpore(board, second.x, second.y, ownerOf(sessionA));
    dropSpore(board, third.x, third.y, ownerOf(sessionB));
    await shownByAll("the spores the server dropped");
    expect(worldStateOf(clients[1]!.runtime.world).spores).toEqual([
      { ...first, ...ownerOf(sessionA) },
      { ...second, ...ownerOf(sessionA) },
      { ...third, ...ownerOf(sessionB) },
    ]);

    // Celui d'un autre joueur tombe sur une case qui en portait un.
    dropSpore(board, first.x, first.y, ownerOf(sessionB));
    await shownByAll("the spore that replaced another");
    expect(worldStateOf(clients[0]!.runtime.world).spores[0]).toEqual({
      ...first,
      ...ownerOf(sessionB),
    });

    // Un spore disparaît.
    removeSpore(board, indexOf(board, second.x, second.y));
    await shownByAll("the spore to disappear");
    expect(worldStateOf(clients[0]!.runtime.world).spores).toHaveLength(2);
  });

  it("shows a waypoint to the client of its player, and to no other", async () => {
    const { url, matchOf } = await serve();
    const a = track(await (await newPlayer(url)).create(DUEL));
    const b = await joinFirst(url);
    await launch(a);
    const [sessionA, sessionB] = await Promise.all([started(a), started(b)]);
    const [clientA, clientB] = [play(sessionA), play(sessionB)];
    const [playerA] = sessionA.welcome.controlledPlayers;
    const [playerB] = sessionB.welcome.controlledPlayers;
    const match = () => matchOf(a.membership!.view.roomId)!;
    const frame = () => {
      clientA.frame(16);
      clientB.frame(16);
      return true;
    };
    const known = (client: GameClient) =>
      Object.fromEntries(
        client.runtime.world.resources.get(WaypointsResource).byPlayer,
      );
    const shown = (client: GameClient) =>
      client.runtime.world.resources.get(WaypointExtractionResource).marker;
    const serverWaypoint = (playerId: string) =>
      waypointOf(match().board, playerId)?.index;

    sessionA.send({
      kind: "set-waypoint",
      playerId: playerA!,
      position: { x: 4, y: 7 },
    });
    await until(() => frame() && shown(clientA) !== null, "its waypoint");
    expect(known(clientA)).toEqual({ [playerA!]: { x: 4, y: 7 } });
    expect(shown(clientA)).toMatchObject({ x: 4, y: 7 });
    expect(serverWaypoint(playerA!)).toBe(indexOf(match().board, 4, 7));

    // L'autre client pose le sien : il l'apprend, pas celui du premier.
    sessionB.send({
      kind: "set-waypoint",
      playerId: playerB!,
      position: { x: 9, y: 2 },
    });
    await until(() => frame() && shown(clientB) !== null, "the other waypoint");
    expect(known(clientB)).toEqual({ [playerB!]: { x: 9, y: 2 } });
    expect(known(clientA)).toEqual({ [playerA!]: { x: 4, y: 7 } });

    sessionA.send({ kind: "set-waypoint", playerId: playerA!, position: null });
    await until(() => frame() && shown(clientA) === null, "no waypoint left");
    expect(known(clientA)).toEqual({});
    expect(serverWaypoint(playerA!)).toBeUndefined();
    expect(known(clientB)).toEqual({ [playerB!]: { x: 9, y: 2 } });
  });

  it("tells a client why its card was not played", async () => {
    const { url, matchOf } = await serve();
    const lobby = track(await (await newPlayer(url)).create(SOLO));
    await launch(lobby);
    const session = await started(lobby);
    const client = play(session);
    const [player] = session.welcome.controlledPlayers;
    const place = cardPlanner(() => matchOf(lobby.membership!.view.roomId)!);
    const played = "flora:flora-birth";
    const facts: GameFact[] = [];
    const frame = () => {
      for (const { facts: told } of session.drainFrames()) {
        facts.push(...(told ?? []));
      }
      client.frame(16);
      return true;
    };

    session.send({
      kind: "play-card",
      playerId: player!,
      cardId: "no-such-card",
      origin: { x: 2, y: 2 },
      rotation: 0,
    });
    session.send(place(player!, played));

    await until(() => frame() && facts.length >= 2, "both answers");
    expect(facts).toEqual([
      {
        type: "card:play-rejected",
        payload: {
          playerId: player,
          cardId: "no-such-card",
          reason: "CARD_NOT_IN_HAND" satisfies ErrorCode,
        },
      },
      { type: "card:played", payload: { playerId: player, cardId: played } },
    ]);
  });

  it("comes back into the game it left, from the list", async () => {
    const { url } = await serve();
    const host = track(await (await newPlayer(url)).create(DUEL));
    const matchmaker = await newPlayer(url);
    const directory = await matchmaker.browse();
    cleanups.push(() => directory.leave());
    await until(() => directory.lobbies.length > 0, "a listed lobby");
    const { roomId } = directory.lobbies[0]!;
    const first = track(await matchmaker.join(roomId, 1));
    await launch(host);
    const before = await started(first);
    const [player] = before.welcome.controlledPlayers;
    const seen = play(before);
    const fixtures = startingFixtures(DUEL);
    /** Les fixtures de la partie, une fois toutes arrivées chez ce client. */
    const shownBy = async (client: GameClient, what: string) => {
      const cells = () => worldStateOf(client.runtime.world).cells;
      await until(
        () => (client.frame(16), cells().length === fixtures.length),
        what,
      );
      return cells();
    };
    const left = await shownBy(seen, "the starting fixtures");
    expect(left.filter((cell) => cell.playerId === player)).toHaveLength(1);

    await first.leave();
    await until(
      () => directory.lobbies[0]?.seats[1]?.connected === false,
      "its seat to wait for it",
    );
    // Un autre compte n'y entre pas ; lui retrouve sa place.
    await expect(
      newPlayer(url).then((other) => other.join(roomId, 1)),
    ).rejects.toThrow();
    const back = track(await matchmaker.join(roomId, 1));
    const after = await started(back);

    expect(after.welcome.controlledPlayers).toEqual([player]);
    // Personne n'a joué : la carte est celle qu'il a quittée.
    expect(await shownBy(play(after), "the game where it left it")).toEqual(
      left,
    );
  });

  it("comes back into a game larger than one buffer of the encoder", async () => {
    const { url, matchOf } = await serve();
    const host = track(
      await (
        await newPlayer(url)
      ).create({ ...DUEL, gridWidth: 40, gridHeight: 40 }),
    );
    const matchmaker = await newPlayer(url);
    const directory = await matchmaker.browse();
    cleanups.push(() => directory.leave());
    await until(() => directory.lobbies.length > 0, "a listed lobby");
    const { roomId } = directory.lobbies[0]!;
    const first = track(await matchmaker.join(roomId, 1));
    await launch(host);
    const stayed = play(await started(host));
    const [player] = (await started(first)).welcome.controlledPlayers;
    const match = () => matchOf(roomId)!;
    const { id: playerId, teamId } = match().players.get(player!)!;
    const cellsOf = (cells: ReadonlyArray<CellRecord>) =>
      JSON.stringify(cells.map(withoutAttributes));
    /** Ce client montre les cellules que le serveur tient, toutes entières. */
    const showsTheGame = (client: GameClient, what: string) =>
      until(
        () => (
          client.frame(16),
          cellsOf(worldStateOf(client.runtime.world).cells) ===
            cellsOf(matchStateOf(match()).cells)
        ),
        what,
      );

    // La partie pousse rangée par rangée, comme elle le ferait en jouant :
    // aucun patch n'est gros, mais l'état entier dépasse de loin le tampon
    // de l'encodeur (`Encoder.BUFFER_SIZE`, 16 Ko).
    const { board, clock } = match();
    for (let y = 0; y < BIG_GAME_ROWS; y++) {
      for (let x = 0; x < board.width; x++) {
        if (board.cells.has(indexOf(board, x, y))) continue;
        insertCell(
          board,
          createCell(
            board,
            {
              x,
              y,
              essenceId: "static",
              life: 100,
              maximumLife: 100,
              reproductionPoints: 10,
              playerId,
              teamId,
              rotationDegrees: 0,
              behaviors: [],
              origin: "card",
            },
            clock.cycle,
          ),
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(board.cells.size).toBeGreaterThan(BIG_GAME_ROWS * (board.width - 1));
    await showsTheGame(stayed, "the big game where it never left");

    // Qui revient reçoit l'état entier d'un coup.
    await first.leave();
    await until(
      () => directory.lobbies[0]?.seats[1]?.connected === false,
      "its seat to wait for it",
    );
    const back = play(await started(track(await matchmaker.join(roomId, 1))));
    await showsTheGame(back, "the big game where it comes back");
  });

  it("shows the game again after a short network cut", async () => {
    const { url, drop, sessionsOf, matchOf } = await serve();
    const store = memoryReconnectionStore();
    const joinedAt = Date.now();
    // Sans sacred-tree : la partie tourne longtemps ici, et ne doit pas finir.
    const lobby = track(
      await (
        await newPlayer(url, store)
      ).create({ ...SOLO, gridWidth: 20, gridHeight: 15, sacredTreeCount: 0 }),
    );
    await launch(lobby);
    const session = await started(lobby);
    const client = play(session);
    const [player] = session.welcome.controlledPlayers;
    const roomId = lobby.membership!.view.roomId;
    const frame = () => {
      client.frame(16);
      return true;
    };
    const shown = () => worldStateOf(client.runtime.world);
    const cycle = () => matchOf(roomId)!.clock.cycle;
    let lost = false;
    lobby.onClose(() => (lost = true));
    session.send({ kind: "set-speed", stepsPerSecond: 20 });
    await until(
      () => frame() && shown().cells.length === 1,
      "the starting cell",
    );
    const place = cardPlanner(() => matchOf(roomId)!);
    session.send(place(player!, "flora:flora-birth"));
    session.send(place(player!, "tree:tree-birth"));
    await until(() => frame() && shown().cells.length > 6, "a living game");

    // Le SDK ne revient de lui-même que dans une room tenue assez longtemps.
    await new Promise((resolve) =>
      setTimeout(resolve, joinedAt + SDK_MIN_UPTIME_MS - Date.now()),
    );
    frame();

    // La connexion tombe ; la partie continue sans ce client, puis le SDK
    // le ramène de lui-même dans la même room.
    const dropped = cycle();
    drop(roomId, sessionsOf(roomId)[0]!);
    await until(() => sessionsOf(roomId).length === 0, "the cut to be seen");
    await until(() => sessionsOf(roomId).length === 1, "the client to be back");
    expect(cycle()).toBeGreaterThan(dropped);
    const back = cycle();
    await until(() => frame() && cycle() > back + 15, "the game to go on");
    session.send({ kind: "set-speed", stepsPerSecond: 0 });
    await until(
      () => frame() && matchOf(roomId)!.clock.stepsPerSecond === 0,
      "the game to stop",
    );
    const reached = matchOf(roomId)!.tick + 2;
    await until(
      () => frame() && tickOf(client) >= reached,
      "the client up to date",
    );

    expect(lost).toBe(false);
    const served = matchStateOf(matchOf(roomId)!);
    expect(served.modifiers.length).toBeGreaterThan(0);
    const world = shown();
    expect({ ...world, cells: world.cells.map(withoutAttributes) }).toEqual({
      ...served,
      cells: served.cells.map(withoutAttributes),
    });
  }, 15_000);

  it("takes its seat back after losing the connection", async () => {
    const { url, drop, sessionsOf } = await serve();
    const store = memoryReconnectionStore();
    const matchmaker = await newPlayer(url, store);
    const first = track(await matchmaker.create(SOLO));
    await launch(first);
    const before = await started(first);
    let lost = false;
    first.onClose(() => (lost = true));
    const roomId = first.membership!.view.roomId;

    drop(roomId, sessionsOf(roomId)[0]!);
    await until(() => lost, "the room to be lost");
    const resumed = await matchmaker.resume();

    expect(resumed).not.toBeNull();
    const after = await started(track(resumed!));
    expect(after.welcome.controlledPlayers).toEqual(
      before.welcome.controlledPlayers,
    );
    const client = play(after);
    await until(
      () => (client.frame(16), tickOf(client) > 0),
      "the game to come back",
    );
  });

  it("has nothing to resume once the server forgot the seat", async () => {
    const { url } = await serve();
    const store = memoryReconnectionStore();
    const matchmaker = await newPlayer(url, store);
    const lobby = await matchmaker.create(SOLO);
    const token = store.load();

    await lobby.leave();
    expect(store.load()).toBeNull();
    store.save(token);

    expect(await matchmaker.resume()).toBeNull();
    expect(store.load()).toBeNull();
  });

  it("keeps its token while the server is unreachable", async () => {
    const { url, stop } = await serve();
    const store = memoryReconnectionStore();
    const matchmaker = await newPlayer(url, store);
    const lobby = await matchmaker.create(SOLO);
    await launch(lobby);
    await started(lobby);
    const token = store.load();
    await stop();
    server = undefined;
    store.save(token);

    await expect(matchmaker.resume()).rejects.toThrow();
    expect(store.load()).toBe(token);
  });
});

/** L'écran montre-t-il une salle prête à lancer ? */
const readyScreen = (screen: AppScreen | undefined) =>
  screen?.kind === "waiting" &&
  screen.membership !== null &&
  readyToStart(screen.membership.view);

describe("online application flow", () => {
  it("browses the lobbies, then plays the one it created", async () => {
    const { url } = await serve();
    const screens: AppScreen[] = [];
    const clients: GameClient[] = [];
    const flow = new AppFlow({
      ...(await signedIn(url)),
      show: (screen) => screens.push(screen),
      startGame: (session) => {
        const client = new GameClient(new FakePlatform(), {}, session);
        clients.push(client);
        return client;
      },
    });
    cleanups.push(() => flow.stop());

    await flow.start();
    expect(screens.at(-1)?.kind).toBe("browsing");
    await flow.createLobby(SOLO);
    await until(() => readyScreen(screens.at(-1)), "the lobby to be ready");
    flow.launchGame();
    await until(() => clients.length === 1, "the game");

    expect(screens.at(-1)).toEqual({ kind: "playing" });
    expect(clients[0]!.config.roster).toEqual({
      teamCount: SOLO.teamCount,
      playersPerTeam: SOLO.playersPerTeam,
    });
  });

  it("goes back to connecting when the server goes away", async () => {
    const { url, stop } = await serve();
    const screens: AppScreen[] = [];
    let destroyed = 0;
    const flow = new AppFlow({
      ...(await signedIn(url)),
      show: (screen) => screens.push(screen),
      startGame: () => ({ destroy: () => (destroyed += 1) }),
      retryDelayMs: 20,
    });
    cleanups.push(() => flow.stop());
    await flow.start();
    await flow.createLobby(SOLO);
    await until(() => readyScreen(screens.at(-1)), "the lobby to be ready");
    flow.launchGame();
    await until(() => screens.at(-1)?.kind === "playing", "the game");

    await stop();
    server = undefined;

    await until(
      () =>
        screens.some(
          (screen) => screen.kind === "connecting" && screen.failures > 1,
        ),
      "the flow to retry",
    );
    expect(destroyed).toBe(1);
  });
});
