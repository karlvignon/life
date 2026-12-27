import { afterEach, describe, expect, it } from "vitest";
import { GameClient } from "@/client/code/App/GameClient";
import { FakePlatform } from "@/client/code/Core/Runtime/FakePlatform";
import {
  connectColyseus,
  type ColyseusConnection,
  type LobbySession,
} from "@/client/code/Lobby/main";
import type { GameSession } from "@/client/code/Net/main";
import {
  startTestServer,
  type TestServer,
} from "@/server/src/rooms/Testing/testServer";
import { COLLECTION_ERROR } from "@/shared/contracts/collection";
import { BUILT_IN_CARDS, DECK_SIZE, DEFAULT_DECK } from "@/shared/content/deck";
import { readyToStart } from "@/shared/content/lobby";
import {
  DEFAULT_LOBBY_CONFIG,
  type LobbyConfig,
} from "@/shared/content/lobbyConfig";
import { worldStateOf } from "../Net/worldState";

const SOLO: LobbyConfig = {
  ...DEFAULT_LOBBY_CONFIG,
  gridWidth: 12,
  gridHeight: 12,
  teamCount: 1,
  playersPerTeam: 1,
};
const CELLS = [
  { x: 1, y: 1, familyId: "mushroom" },
  { x: 2, y: 1, familyId: "mushroom" },
];
/** Un autre dessin, d'une seule cellule : il passe sous tout barème. */
const OTHER_CELLS = [{ x: 0, y: 0, familyId: "flora" }];
const builtIn = BUILT_IN_CARDS.map(({ id }) => id);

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

/** Attend qu'une condition devienne vraie : le réseau a son rythme. */
async function until(condition: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 4000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

let players = 0;

/** Un client de ce serveur, connecté à un compte qu'il vient d'ouvrir. */
async function signedIn(url: string): Promise<ColyseusConnection> {
  const connection = connectColyseus(url);
  players += 1;
  const outcome = await connection.accounts.register({
    email: `deck-${players}@life.test`,
    password: "a password",
    displayName: `Player ${players}`,
  });
  if (!outcome.ok) throw new Error(`sign-up refused: ${outcome.issue}`);
  return connection;
}

/** Une partie à un joueur, lancée, et ce que son client en montre. */
async function soloGame({ matchmaker }: ColyseusConnection) {
  const lobby: LobbySession = await matchmaker.create(SOLO);
  cleanups.push(() => lobby.leave().catch(() => undefined));
  let session: GameSession | undefined;
  lobby.onStart((value) => (session = value));
  await until(
    () => lobby.membership !== null && readyToStart(lobby.membership.view),
    "a full room",
  );
  lobby.launch();
  await until(() => session !== undefined, "the game to start");
  const client = new GameClient(new FakePlatform(), {}, session!);
  cleanups.push(() => client.destroy());
  const [player] = session!.welcome.controlledPlayers;
  const hand = () => {
    client.frame(16);
    return worldStateOf(client.runtime.world).hands[player!] ?? [];
  };
  await until(() => hand().length > 0, "a hand");
  return { lobby, session: session!, client, hand };
}

async function collectionOf({ collections }: ColyseusConnection) {
  const outcome = await collections.load();
  if (!outcome.ok) throw new Error(`collection refused: ${outcome.issue}`);
  return outcome.collection;
}

describe("deck and collection, online", () => {
  it("starts an account with the default deck, which is its hand in a game", async () => {
    const { url } = await serve();
    const connection = await signedIn(url);

    expect(await collectionOf(connection)).toEqual({
      cards: [],
      deck: DEFAULT_DECK,
    });
    const { hand } = await soloGame(connection);
    expect(hand()).toEqual(DEFAULT_DECK);
  });

  it("plays the next game with the deck it saved", async () => {
    const { url } = await serve();
    const connection = await signedIn(url);
    const deck = [builtIn[6]!, DEFAULT_DECK[0]!, builtIn[3]!];

    const saved = await connection.collections.saveDeck(deck);

    expect(saved).toEqual({ ok: true, collection: { cards: [], deck } });
    const { hand } = await soloGame(connection);
    expect(hand()).toEqual(deck);
  });

  it("is told why a deck is refused, and keeps the one it had", async () => {
    const { url } = await serve();
    const connection = await signedIn(url);

    const refused = await connection.collections.saveDeck(
      builtIn.slice(0, DECK_SIZE + 1),
    );

    expect(refused).toEqual({ ok: false, issue: COLLECTION_ERROR.deckInvalid });
    expect((await collectionOf(connection)).deck).toEqual(DEFAULT_DECK);
  });

  it("keeps a card saved in a game, puts it in a deck, plays it in the next game, then removes it", async () => {
    const { url } = await serve();
    const connection = await signedIn(url);
    const first = await soloGame(connection);
    const playerId = first.session.welcome.controlledPlayers[0]!;

    // Créée sans demander à la garder : elle ne vit que dans cette partie.
    first.session.send({ kind: "create-card", playerId, cells: CELLS });
    await until(() => first.hand().length > DEFAULT_DECK.length, "the card");
    first.session.send({
      kind: "create-card",
      playerId,
      cells: OTHER_CELLS,
      save: true,
    });
    await until(
      () => first.hand().length > DEFAULT_DECK.length + 1,
      "the saved card",
    );
    const [unsaved, cardId] = first.hand().slice(-2) as [string, string];
    expect(first.hand()).toEqual([...DEFAULT_DECK, unsaved, cardId]);

    // Gardée pour le compte : elle est dans sa collection, pas dans son deck.
    let collection = await collectionOf(connection);
    await until(() => {
      void collectionOf(connection).then((value) => (collection = value));
      return collection.cards.length === 1;
    }, "the card to be kept");
    expect(collection).toEqual({
      cards: [
        { id: cardId, label: "Custom 2", drawings: { square: OTHER_CELLS } },
      ],
      deck: DEFAULT_DECK,
    });

    // Modifiée puis gardée de nouveau : la version gardée est remplacée,
    // sous son identifiant. Retirée de la main, elle reste gardée.
    first.session.send({
      kind: "create-card",
      playerId,
      cells: CELLS,
      editedCardId: cardId,
      save: true,
    });
    await until(() => !first.hand().includes(cardId), "the next version");
    await until(() => {
      void collectionOf(connection).then((value) => (collection = value));
      return (
        collection.cards[0]?.drawings.square?.[0]?.familyId ===
        CELLS[0]!.familyId
      );
    }, "the next version to be kept");
    expect(collection.cards).toEqual([
      { id: cardId, label: "Custom 2", drawings: { square: CELLS } },
    ]);
    first.session.send({
      kind: "discard-card",
      playerId,
      cardId: first.hand().at(-1)!,
    });
    await until(
      () => first.hand().length === DEFAULT_DECK.length + 1,
      "the card out of the hand",
    );
    expect(first.hand()).toEqual([...DEFAULT_DECK, unsaved]);
    expect((await collectionOf(connection)).cards).toHaveLength(1);
    await first.lobby.leave();

    const deck = [cardId, DEFAULT_DECK[0]!];
    expect((await connection.collections.saveDeck(deck)).ok).toBe(true);
    const second = await soloGame(connection);
    expect(second.hand()).toEqual(deck);
    expect(
      worldStateOf(second.client.runtime.world).createdCards.map(
        ({ id }) => id,
      ),
    ).toEqual([cardId]);
    await second.lobby.leave();

    expect(await connection.collections.removeCard(cardId)).toEqual({
      ok: true,
      collection: { cards: [], deck: [DEFAULT_DECK[0]] },
    });
    expect(await connection.collections.removeCard(cardId)).toEqual({
      ok: false,
      issue: COLLECTION_ERROR.cardNotFound,
    });
    const third = await soloGame(connection);
    expect(third.hand()).toEqual([DEFAULT_DECK[0]]);
  });

  it("shows nothing of an account to another", async () => {
    const { url } = await serve();
    const ada = await signedIn(url);
    const eve = await signedIn(url);
    await ada.collections.saveDeck([builtIn[6]!]);

    expect((await collectionOf(eve)).deck).toEqual(DEFAULT_DECK);
    expect((await collectionOf(ada)).deck).toEqual([builtIn[6]]);
  });

  it("answers that the server is unavailable once signed out or cut off", async () => {
    const { url, stop } = await serve();
    const connection = await signedIn(url);
    await connection.accounts.signOut();

    expect(await connection.collections.load()).toEqual({
      ok: false,
      issue: COLLECTION_ERROR.unauthorized,
    });

    await stop();
    server = undefined;
    expect(await connection.collections.load()).toEqual({
      ok: false,
      issue: COLLECTION_ERROR.unavailable,
    });
  });
});
