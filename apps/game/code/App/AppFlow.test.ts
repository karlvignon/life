import { describe, expect, it } from "vitest";
import { DEFAULT_LOBBY_CONFIG } from "@/server/src/content/lobbyConfig";
import { AUTH_ERROR } from "@/server/src/contracts/account";
import { emptySeats, type LobbyView } from "@/server/src/content/lobby";
import { COLLECTION_ERROR } from "@/server/src/contracts/collection";
import {
  BUILT_IN_CARDS,
  DECK_SIZE,
  DEFAULT_DECK,
} from "@/server/src/content/deck";
import type { Account, Accounts } from "../Account/main";
import type {
  Collection,
  CollectionOutcome,
  Collections,
  DeckScreenState,
} from "../Deck/main";
import type {
  LobbyDirectory,
  LobbyMembership,
  LobbySession,
  Matchmaker,
} from "../Lobby/main";
import type { GameSession } from "../Net/main";
import {
  AppFlow,
  CARD_REMOVE_REFUSED,
  CREATE_REFUSED,
  DECK_LOAD_FAILED,
  DECK_SAVE_REFUSED,
  GAME_FAILED,
  JOIN_REFUSED,
  type AppScreen,
} from "./AppFlow";

const membership = (roomId: string): LobbyMembership => ({
  view: {
    roomId,
    phase: "waiting",
    config: DEFAULT_LOBBY_CONFIG,
    seats: emptySeats(DEFAULT_LOBBY_CONFIG),
  },
  playerId: "ada",
});

/** Session de jeu inerte : le flux ne fait que la passer au jeu. */
const SESSION = {} as GameSession;

/** Une salle que le test pilote à la main. */
class FakeLobby implements LobbySession {
  membership: LobbyMembership | null = null;
  left = false;
  launches = 0;
  private listeners: {
    change?: (membership: LobbyMembership) => void;
    start?: (session: GameSession) => void;
    close?: () => void;
  } = {};

  constructor(readonly name: string) {}

  onChange(listener: (membership: LobbyMembership) => void): void {
    this.listeners.change = listener;
  }
  readonly asked: number[] = [];
  takeSeat(seat: number): void {
    this.asked.push(seat);
  }
  launch(): void {
    this.launches += 1;
  }
  onStart(listener: (session: GameSession) => void): void {
    this.listeners.start = listener;
  }
  onClose(listener: () => void): void {
    this.listeners.close = listener;
  }
  async leave(): Promise<void> {
    this.left = true;
  }

  change(): void {
    this.listeners.change?.(membership(this.name));
  }
  start(): void {
    this.listeners.start?.(SESSION);
  }
  close(): void {
    this.listeners.close?.();
  }
}

/** Une liste de lobbies que le test remplit et coupe à la main. */
class FakeDirectory implements LobbyDirectory {
  lobbies: LobbyView[] = [];
  left = false;
  private change = () => {};
  private lost = () => {};
  onChange(listener: () => void): void {
    this.change = listener;
  }
  onClose(listener: () => void): void {
    this.lost = listener;
  }
  async leave(): Promise<void> {
    this.left = true;
  }
  update(...roomIds: string[]): void {
    this.lobbies = roomIds.map((roomId) => membership(roomId).view);
    this.change();
  }
  close(): void {
    this.lost();
  }
}

const DOWN = () => Promise.reject(new Error("server unreachable"));

const ADA: Account = { id: "ada", email: "ada@life.test", displayName: "Ada" };
const SIGN_UP = { email: ADA.email, password: "secret", displayName: "Ada" };

/**
 * Monte un flux sur un matchmaker et des comptes dont le test écrit chaque
 * réponse. Sans précision, le client est déjà connecté au compte d'Ada.
 */
function setup(
  answers: Partial<Matchmaker> = {},
  accounts: Partial<Accounts> = {},
  collections: Partial<Collections> = {},
) {
  const screens: AppScreen[] = [];
  const games: { destroyed: boolean; destroy(): void }[] = [];
  const waits: number[] = [];
  const directories: FakeDirectory[] = [];
  const flow = new AppFlow({
    accounts: {
      restore: async () => ADA,
      register: DOWN,
      signIn: DOWN,
      signOut: async () => undefined,
      ...accounts,
    },
    matchmaker: {
      resume: async () => null,
      browse: async () => {
        const directory = new FakeDirectory();
        directories.push(directory);
        return directory;
      },
      join: DOWN,
      create: DOWN,
      ...answers,
    },
    collections: {
      load: DOWN,
      saveDeck: DOWN,
      removeCard: DOWN,
      ...collections,
    },
    show: (screen) => screens.push(screen),
    startGame: () => {
      const game = {
        destroyed: false,
        destroy() {
          game.destroyed = true;
        },
      };
      games.push(game);
      return game;
    },
    retryDelayMs: 250,
    wait: async (ms) => {
      waits.push(ms);
    },
  });
  return { flow, screens, games, waits, directories };
}

/** Un flux déjà entré dans une salle, choisie dans la liste. */
async function inLobby() {
  const lobby = new FakeLobby("a");
  const context = setup({ join: async () => lobby });
  await context.flow.start();
  await context.flow.joinLobby("a", 1);
  return { ...context, lobby };
}

const kinds = (screens: AppScreen[]) => screens.map((screen) => screen.kind);

/** Laisse aboutir ce que le flux a lancé sans qu'on l'attende. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("AppFlow — the account", () => {
  /** Des comptes où personne n'est connecté tant qu'on ne l'a pas demandé. */
  function signedOutAccounts(answers: Partial<Accounts> = {}) {
    let current: Account | null = null;
    const calls: string[] = [];
    const accounts: Accounts = {
      restore: async () => current,
      signIn: async (email) => {
        calls.push(`signIn ${email}`);
        current = ADA;
        return { ok: true, account: ADA };
      },
      register: async ({ displayName }) => {
        calls.push(`register ${displayName}`);
        current = ADA;
        return { ok: true, account: ADA };
      },
      signOut: async () => {
        calls.push("signOut");
        current = null;
      },
      ...answers,
    };
    return { accounts, calls };
  }
  const SIGN_IN_SCREEN = { kind: "signedOut", issue: null, busy: false };

  it("asks for an account before anything else", async () => {
    const { accounts } = signedOutAccounts();
    const { flow, screens, directories } = setup({ resume: DOWN }, accounts);

    await flow.start();

    expect(screens).toEqual([
      { kind: "connecting", failures: 0 },
      SIGN_IN_SCREEN,
    ]);
    // Ni liste ni place reprise sans compte.
    expect(directories).toHaveLength(0);
  });

  it("signs in, then shows the lobbies under that account", async () => {
    const { accounts, calls } = signedOutAccounts();
    const { flow, screens } = setup({}, accounts);
    await flow.start();

    await flow.signIn(ADA.email, "secret");

    expect(calls).toEqual([`signIn ${ADA.email}`]);
    expect(screens.slice(2)).toEqual([
      { kind: "signedOut", issue: null, busy: true },
      { kind: "connecting", failures: 0 },
      {
        kind: "browsing",
        lobbies: [],
        notice: null,
        signedInAs: "Ada",
        playerId: "ada",
      },
    ]);
  });

  it("opens an account, then shows the lobbies under it", async () => {
    const { accounts, calls } = signedOutAccounts();
    const { flow, screens } = setup({}, accounts);
    await flow.start();

    await flow.register(SIGN_UP);

    expect(calls).toEqual(["register Ada"]);
    expect(screens.at(-1)).toMatchObject({
      kind: "browsing",
      signedInAs: "Ada",
      playerId: "ada",
    });
  });

  it("stays on the sign-in screen and says why when it is refused", async () => {
    const { accounts } = signedOutAccounts({
      signIn: async () => ({
        ok: false,
        issue: AUTH_ERROR.invalidCredentials,
      }),
      register: async () => ({ ok: false, issue: AUTH_ERROR.emailTaken }),
    });
    const { flow, screens, directories } = setup({}, accounts);
    await flow.start();

    await flow.signIn(ADA.email, "wrong");
    expect(screens.at(-1)).toEqual({
      kind: "signedOut",
      issue: AUTH_ERROR.invalidCredentials,
      busy: false,
    });
    await flow.register(SIGN_UP);
    expect(screens.at(-1)).toEqual({
      kind: "signedOut",
      issue: AUTH_ERROR.emailTaken,
      busy: false,
    });

    expect(directories).toHaveLength(0);
  });

  it("says the server did not answer when a request is lost", async () => {
    const { accounts } = signedOutAccounts({ signIn: DOWN });
    const { flow, screens } = setup({}, accounts);
    await flow.start();

    await flow.signIn(ADA.email, "secret");

    expect(screens.at(-1)).toEqual({
      kind: "signedOut",
      issue: AUTH_ERROR.unavailable,
      busy: false,
    });
  });

  it("makes one request at a time", async () => {
    let release = (): void => undefined;
    let requests = 0;
    const { accounts } = signedOutAccounts({
      signIn: () => {
        requests += 1;
        return new Promise((resolve) => {
          release = () => resolve({ ok: true, account: ADA });
        });
      },
    });
    const { flow } = setup({}, { ...accounts, restore: async () => null });
    await flow.start();

    const first = flow.signIn(ADA.email, "secret");
    await flow.signIn(ADA.email, "secret");
    await flow.register(SIGN_UP);
    release();
    await first;

    expect(requests).toBe(1);
  });

  it("ignores a sign-in that does not come from the sign-in screen", async () => {
    const { accounts, calls } = signedOutAccounts();
    const { flow, screens } = setup(
      {},
      { ...accounts, restore: async () => ADA },
    );
    await flow.start();
    const shown = screens.length;

    await flow.signIn(ADA.email, "secret");
    await flow.register(SIGN_UP);

    expect(calls).toEqual([]);
    expect(screens).toHaveLength(shown);
  });

  it("retries until the server says whose account this is", async () => {
    let attempts = 0;
    const { flow, screens, waits } = setup(
      {},
      {
        restore: async () => {
          attempts += 1;
          if (attempts < 3) throw new Error("server unreachable");
          return ADA;
        },
      },
    );

    await flow.start();

    expect(kinds(screens)).toEqual([
      "connecting",
      "connecting",
      "connecting",
      "browsing",
    ]);
    expect(waits).toEqual([250, 250]);
  });

  it("asks again when the server no longer knows the account", async () => {
    let known = true;
    const { flow, screens, directories } = setup(
      {},
      { restore: async () => (known ? ADA : null) },
    );
    await flow.start();

    // Le jeton a expiré : la liste se perd, et le compte n'est plus reconnu.
    known = false;
    directories[0]!.close();
    await settled();

    expect(screens.at(-1)).toEqual(SIGN_IN_SCREEN);
    expect(directories).toHaveLength(1);
  });

  it("signs out: gives its seat back, forgets the account, asks for one", async () => {
    const lobby = new FakeLobby("a");
    const { accounts, calls } = signedOutAccounts();
    const { flow, screens, games } = setup(
      { join: async () => lobby },
      { ...accounts, restore: async () => ADA },
    );
    await flow.start();
    await flow.joinLobby("a", 1);
    lobby.start();

    await flow.signOut();

    expect(lobby.left).toBe(true);
    expect(games[0]!.destroyed).toBe(true);
    expect(calls).toEqual(["signOut"]);
    expect(screens.at(-1)).toEqual(SIGN_IN_SCREEN);
    // Ce qui arrive encore de la salle quittée ne réveille rien.
    lobby.close();
    await settled();
    expect(screens.at(-1)).toEqual(SIGN_IN_SCREEN);
  });

  it("forgets the account on this client even when the server is down", async () => {
    const { flow, screens } = setup({}, { signOut: DOWN });
    await flow.start();

    await flow.signOut();

    expect(screens.at(-1)).toEqual(SIGN_IN_SCREEN);
  });
});

describe("AppFlow — the lobby list", () => {
  it("shows the lobbies, and follows them", async () => {
    const { flow, screens, directories } = setup();

    await flow.start();
    directories[0]!.update("a", "b");

    expect(screens).toEqual([
      { kind: "connecting", failures: 0 },
      {
        kind: "browsing",
        lobbies: [],
        notice: null,
        signedInAs: "Ada",
        playerId: "ada",
      },
      {
        kind: "browsing",
        lobbies: [membership("a").view, membership("b").view],
        notice: null,
        signedInAs: "Ada",
        playerId: "ada",
      },
    ]);
  });

  it("takes back the seat it held before showing the list", async () => {
    const held = new FakeLobby("held");
    const { flow, screens, directories } = setup({ resume: async () => held });

    await flow.start();

    expect(directories).toHaveLength(0);
    expect(kinds(screens)).toEqual(["connecting", "waiting"]);
  });

  it("retries until the server answers", async () => {
    let attempts = 0;
    const { flow, screens, waits } = setup({
      browse: async () => {
        attempts += 1;
        return attempts < 3 ? DOWN() : new FakeDirectory();
      },
    });

    await flow.start();

    expect(screens).toEqual([
      { kind: "connecting", failures: 0 },
      { kind: "connecting", failures: 1 },
      { kind: "connecting", failures: 2 },
      {
        kind: "browsing",
        lobbies: [],
        notice: null,
        signedInAs: "Ada",
        playerId: "ada",
      },
    ]);
    expect(waits).toEqual([250, 250]);
  });

  it("reconnects when the list is lost", async () => {
    const { flow, screens, directories } = setup();
    await flow.start();

    directories[0]!.close();
    await settled();

    expect(kinds(screens)).toEqual([
      "connecting",
      "browsing",
      "connecting",
      "browsing",
    ]);
  });

  it("asks for the seat the player picked, then leaves the list", async () => {
    const asked: [string, number][] = [];
    const lobby = new FakeLobby("a");
    const { flow, screens, directories } = setup({
      join: async (...args) => {
        asked.push(args);
        return lobby;
      },
    });
    await flow.start();

    await flow.joinLobby("a", 1);
    directories[0]!.update("b");
    directories[0]!.close();

    expect(asked).toEqual([["a", 1]]);
    expect(directories[0]!.left).toBe(true);
    expect(screens.at(-1)).toEqual({ kind: "waiting", membership: null });
  });

  it("stays on the list and says why when it is refused", async () => {
    const { flow, screens, directories } = setup();
    await flow.start();

    await flow.joinLobby("a", 1);
    directories[0]!.update("a");
    expect(screens.at(-1)).toMatchObject({ notice: JOIN_REFUSED });
    await flow.createLobby(DEFAULT_LOBBY_CONFIG);
    expect(screens.at(-1)).toMatchObject({ notice: CREATE_REFUSED });

    expect(directories[0]!.left).toBe(false);
  });

  it("makes one request at a time", async () => {
    let joins = 0;
    const { flow } = setup({
      join: async () => {
        joins += 1;
        return new FakeLobby("a");
      },
    });
    await flow.start();

    await Promise.all([flow.joinLobby("a", 0), flow.joinLobby("a", 1)]);

    expect(joins).toBe(1);
  });
});

describe("AppFlow — waiting, then playing", () => {
  it("shows the room as it fills", async () => {
    const { lobby, screens } = await inLobby();

    lobby.change();

    expect(screens.at(-1)).toEqual({
      kind: "waiting",
      membership: membership("a"),
    });
  });

  it("passes on a seat change and a launch, and waits for the answer", async () => {
    const { flow, lobby, games } = await inLobby();

    flow.takeSeat(2);
    flow.launchGame();

    expect(lobby.asked).toEqual([2]);
    expect(lobby.launches).toBe(1);
    expect(games).toHaveLength(0);
  });

  it("starts the game when the room does", async () => {
    const { lobby, screens, games } = await inLobby();

    lobby.start();
    lobby.change();
    lobby.start();

    expect(games).toHaveLength(1);
    expect(screens.at(-1)).toEqual({ kind: "playing" });
  });

  it("starts over when the room is lost", async () => {
    const { lobby, screens, games } = await inLobby();
    lobby.start();

    lobby.close();
    await settled();

    expect(games[0]!.destroyed).toBe(true);
    expect(kinds(screens).slice(-3)).toEqual([
      "playing",
      "connecting",
      "browsing",
    ]);
  });
});

describe("AppFlow — leaving", () => {
  it("ends its game and goes back to the list", async () => {
    const { flow, lobby, games, screens } = await inLobby();
    lobby.start();

    await flow.leave();
    // L'ancienne salle ne compte plus, quoi qu'elle dise encore.
    lobby.start();
    lobby.change();
    lobby.close();

    expect(games).toEqual([expect.objectContaining({ destroyed: true })]);
    expect(lobby.left).toBe(true);
    expect(kinds(screens).at(-1)).toBe("browsing");
  });

  it("leaves a game that failed, and says so on the list", async () => {
    const { flow, lobby, games, screens } = await inLobby();
    lobby.start();

    await flow.gameFailed();

    expect(games[0]!.destroyed).toBe(true);
    expect(lobby.left).toBe(true);
    expect(screens.at(-1)).toMatchObject({
      kind: "browsing",
      notice: GAME_FAILED,
    });
  });

  it("gives its seat back and shows the list even when its game cannot stop", async () => {
    const next = new FakeLobby("b");
    const lobby = new FakeLobby("a");
    const rooms = [lobby, next];
    const { flow, games, screens } = setup({
      join: async () => rooms.shift()!,
    });
    await flow.start();
    await flow.joinLobby("a", 1);
    lobby.start();
    games[0]!.destroy = () => {
      throw new Error("the game cannot stop");
    };

    await expect(flow.leave()).rejects.toThrow("the game cannot stop");

    expect(lobby.left).toBe(true);
    expect(kinds(screens).at(-1)).toBe("browsing");
    // Ce jeu n'est plus le jeu courant : la salle suivante s'affiche.
    await flow.joinLobby("b", 1);
    next.change();
    expect(screens.at(-1)).toEqual({
      kind: "waiting",
      membership: membership("b"),
    });
  });

  it("stops for good", async () => {
    const { flow, lobby, games, screens } = await inLobby();
    lobby.start();
    const shown = screens.length;

    await flow.stop();
    lobby.change();
    lobby.close();
    await settled();

    expect(games[0]!.destroyed).toBe(true);
    expect(lobby.left).toBe(true);
    expect(screens).toHaveLength(shown);
  });

  it("gives back a seat obtained after it stopped", async () => {
    const late = new FakeLobby("late");
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { flow, screens } = setup({ join: () => gate.then(() => late) });
    await flow.start();
    const joining = flow.joinLobby("late", 0);

    await flow.stop();
    release();
    await joining;

    expect(late.left).toBe(true);
    expect(kinds(screens)).toEqual(["connecting", "browsing"]);
  });
});

describe("AppFlow — the deck", () => {
  const OWN = {
    id: "custom:own",
    label: "Mine",
    cells: [{ x: 0, y: 0, familyId: "flora" }],
  };
  const KEPT: Collection = { cards: [OWN], deck: DEFAULT_DECK };
  const extra = BUILT_IN_CARDS.map(({ id }) => id).find(
    (id) => !DEFAULT_DECK.includes(id),
  )!;
  const kept = (collection: Collection): CollectionOutcome => ({
    ok: true,
    collection,
  });
  const refused: CollectionOutcome = {
    ok: false,
    issue: COLLECTION_ERROR.deckInvalid,
  };

  /** Un flux sur la liste, dont le serveur garde `KEPT` et note les demandes. */
  async function browsing(answers: Partial<Collections> = {}) {
    const saved: ReadonlyArray<string>[] = [];
    const removed: string[] = [];
    const context = setup(
      {},
      {},
      {
        load: async () => kept(KEPT),
        saveDeck: async (cardIds) => {
          saved.push(cardIds);
          return kept({ ...KEPT, deck: cardIds });
        },
        removeCard: async (cardId) => {
          removed.push(cardId);
          return kept({ cards: [], deck: DEFAULT_DECK });
        },
        ...answers,
      },
    );
    await context.flow.start();
    return { ...context, saved, removed };
  }
  const deckOf = (screens: AppScreen[]) => screens.at(-1) as DeckScreenState;

  it("opens over the list, loading, then shows the cards and the deck kept", async () => {
    const { flow, screens } = await browsing();

    await flow.openDeck();

    expect(screens.slice(-2)).toEqual([
      { kind: "deck", collection: null, deck: [], busy: true, notice: null },
      {
        kind: "deck",
        collection: KEPT,
        deck: DEFAULT_DECK,
        busy: false,
        notice: null,
      },
    ]);
  });

  it("says so when the cards cannot be loaded, and still goes back", async () => {
    const { flow, screens } = await browsing({ load: DOWN });

    await flow.openDeck();

    expect(deckOf(screens)).toEqual({
      kind: "deck",
      collection: null,
      deck: [],
      busy: false,
      notice: DECK_LOAD_FAILED,
    });
    flow.toggleDeckCard(extra);
    await flow.saveDeck();
    expect(deckOf(screens).deck).toEqual([]);

    flow.closeDeck();
    expect(kinds(screens).at(-1)).toBe("browsing");
  });

  it("puts a card in the deck and takes it out, without asking the server", async () => {
    const { flow, screens, saved } = await browsing();
    await flow.openDeck();

    flow.toggleDeckCard(extra);
    expect(deckOf(screens).deck).toEqual([...DEFAULT_DECK, extra]);
    flow.toggleDeckCard(DEFAULT_DECK[0]!);
    expect(deckOf(screens).deck).toEqual([...DEFAULT_DECK.slice(1), extra]);

    expect(saved).toEqual([]);
  });

  it("never holds more cards than a deck", async () => {
    const { flow, screens } = await browsing();
    await flow.openDeck();

    for (const { id } of BUILT_IN_CARDS) {
      if (!DEFAULT_DECK.includes(id)) flow.toggleDeckCard(id);
    }

    expect(deckOf(screens).deck).toHaveLength(DECK_SIZE);
  });

  it("saves the deck being composed, then goes back to the list", async () => {
    const { flow, screens, saved } = await browsing();
    await flow.openDeck();
    flow.toggleDeckCard(extra);

    await flow.saveDeck();

    expect(saved).toEqual([[...DEFAULT_DECK, extra]]);
    expect(kinds(screens).slice(-2)).toEqual(["deck", "browsing"]);
    expect(screens.at(-2)).toMatchObject({ busy: true });
  });

  it("stays on the deck and says why when the save is refused or lost", async () => {
    for (const saveDeck of [async () => refused, DOWN]) {
      const { flow, screens } = await browsing({ saveDeck });
      await flow.openDeck();
      flow.toggleDeckCard(extra);

      await flow.saveDeck();

      expect(deckOf(screens)).toEqual({
        kind: "deck",
        collection: KEPT,
        deck: [...DEFAULT_DECK, extra],
        busy: false,
        notice: DECK_SAVE_REFUSED,
      });
    }
  });

  it("goes back to the list without saving", async () => {
    const { flow, screens, saved } = await browsing();
    await flow.openDeck();
    flow.toggleDeckCard(extra);

    flow.closeDeck();
    await flow.openDeck();

    expect(saved).toEqual([]);
    // Ce qui n'a pas été gardé est oublié : le deck repart de celui du serveur.
    expect(deckOf(screens).deck).toEqual(DEFAULT_DECK);
  });

  it("removes a created card from the collection and from the deck being composed", async () => {
    const { flow, screens, removed } = await browsing();
    await flow.openDeck();
    flow.toggleDeckCard(OWN.id);
    flow.toggleDeckCard(extra);

    await flow.removeCard(OWN.id);

    expect(removed).toEqual([OWN.id]);
    expect(deckOf(screens)).toEqual({
      kind: "deck",
      collection: { cards: [], deck: DEFAULT_DECK },
      // Le reste de ce qu'il composait n'a pas bougé.
      deck: [...DEFAULT_DECK, extra],
      busy: false,
      notice: null,
    });
  });

  it("keeps the card and says why when the removal is refused", async () => {
    const { flow, screens } = await browsing({
      removeCard: async () => ({
        ok: false,
        issue: COLLECTION_ERROR.cardNotFound,
      }),
    });
    await flow.openDeck();
    flow.toggleDeckCard(OWN.id);

    await flow.removeCard(OWN.id);

    expect(deckOf(screens)).toMatchObject({
      collection: KEPT,
      deck: [...DEFAULT_DECK, OWN.id],
      notice: CARD_REMOVE_REFUSED,
    });
  });

  it("makes one request at a time, and changes nothing meanwhile", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { flow, screens, saved, removed } = await browsing({
      saveDeck: async (cardIds) => {
        saved.push(cardIds);
        await gate;
        return refused;
      },
    });
    await flow.openDeck();
    flow.toggleDeckCard(extra);

    const saving = flow.saveDeck();
    flow.toggleDeckCard(DEFAULT_DECK[0]!);
    void flow.saveDeck();
    void flow.removeCard(OWN.id);
    release();
    await saving;

    expect(saved).toHaveLength(1);
    expect(removed).toEqual([]);
    expect(deckOf(screens).deck).toEqual([...DEFAULT_DECK, extra]);
  });

  it("leaves alone a deck reopened while an answer was on its way", async () => {
    for (const ask of ["saveDeck", "removeCard"] as const) {
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      const { flow, screens } = await browsing({
        [ask]: () => gate.then(() => kept({ cards: [], deck: [extra] })),
      });
      await flow.openDeck();
      flow.toggleDeckCard(OWN.id);
      const asking =
        ask === "saveDeck" ? flow.saveDeck() : flow.removeCard(OWN.id);

      flow.closeDeck();
      await flow.openDeck();
      flow.toggleDeckCard(OWN.id);
      const shown = screens.length;
      release();
      await asking;

      // Ni fermé, ni changé par la réponse à l'écran d'avant.
      expect(screens).toHaveLength(shown);
      expect(deckOf(screens)).toMatchObject({
        kind: "deck",
        collection: KEPT,
        deck: [...DEFAULT_DECK, OWN.id],
      });
    }
  });

  it("stays in front of the list while it changes", async () => {
    const { flow, screens, directories } = await browsing();
    await flow.openDeck();
    flow.toggleDeckCard(extra);

    directories[0]!.update("a", "b");

    expect(deckOf(screens)).toMatchObject({
      kind: "deck",
      deck: [...DEFAULT_DECK, extra],
    });
    flow.closeDeck();
    expect(screens.at(-1)).toMatchObject({
      kind: "browsing",
      lobbies: [{ roomId: "a" }, { roomId: "b" }],
    });
  });

  it("enters no lobby from the deck screen", async () => {
    const lobby = new FakeLobby("a");
    const { flow, screens } = setup(
      { join: async () => lobby, create: async () => lobby },
      {},
      { load: async () => kept(KEPT) },
    );
    await flow.start();
    await flow.openDeck();

    await flow.joinLobby("a", 0);
    await flow.createLobby(DEFAULT_LOBBY_CONFIG);

    expect(kinds(screens).at(-1)).toBe("deck");
  });

  it("only opens from the list", async () => {
    const { flow, screens } = await inLobby();
    const shown = screens.length;

    await flow.openDeck();
    flow.toggleDeckCard(extra);
    await flow.saveDeck();
    flow.closeDeck();

    expect(screens).toHaveLength(shown);
  });

  it("drops the deck when the server is lost, and an answer that comes after", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { flow, screens, directories } = await browsing({
      load: () => gate.then(() => kept(KEPT)),
    });
    const opening = flow.openDeck();

    directories[0]!.close();
    await settled();
    release();
    await opening;

    expect(kinds(screens).at(-1)).toBe("browsing");
    // La liste retrouvée est bien la liste : le deck ne revient pas devant.
    directories[1]!.update("a");
    expect(kinds(screens).at(-1)).toBe("browsing");
  });

  it("is gone as soon as the list is lost", async () => {
    const first = new FakeDirectory();
    let browsed = 0;
    const { flow, screens } = setup(
      {
        // La liste revient une fois, puis le serveur ne répond plus.
        browse: () =>
          (browsed += 1) === 1
            ? Promise.resolve(first)
            : new Promise<never>(() => {}),
      },
      {},
      { load: async () => kept(KEPT) },
    );
    await flow.start();
    await flow.openDeck();

    first.close();
    await settled();
    flow.toggleDeckCard(extra);
    await flow.saveDeck();

    expect(kinds(screens).at(-1)).toBe("connecting");
  });

  it("forgets the deck when the player signs out", async () => {
    const { flow, screens } = await browsing();
    await flow.openDeck();

    await flow.signOut();

    expect(kinds(screens).at(-1)).toBe("signedOut");
    flow.toggleDeckCard(extra);
    expect(kinds(screens).at(-1)).toBe("signedOut");
  });
});
