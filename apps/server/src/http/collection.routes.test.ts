import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  COLLECTION_ERROR,
  SAVE_DECK_MAX_CARDS,
} from "@/shared/contracts/collection";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import { BUILT_IN_CARDS, DECK_SIZE, DEFAULT_DECK } from "@/shared/content/deck";
import { startTestServer, type TestServer } from "../rooms/Testing/testServer";

let server: TestServer;

beforeEach(async () => {
  server = await startTestServer({ dev: false });
});
afterEach(() => server.stop());

interface Reply {
  readonly status: number;
  readonly body: Record<string, unknown>;
}

async function call(
  method: "GET" | "POST",
  path: string,
  token?: string,
  body?: unknown,
): Promise<Reply> {
  const response = await fetch(`${server.url}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      // Comme le ferait un navigateur servi d'ailleurs.
      origin: "http://localhost:5173",
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : {} };
}

const collection = (token?: string) => call("GET", "/collection", token);
const saveDeck = (token: string | undefined, cardIds: unknown) =>
  call("POST", "/collection/deck", token, { cardIds });
const removeCard = (token: string | undefined, cardId: unknown) =>
  call("POST", "/collection/remove-card", token, { cardId });

const card = (id: string): CustomCardDraft => ({
  id,
  label: id,
  cells: [{ x: 0, y: 0, familyId: "flora" }],
});
const builtIn = BUILT_IN_CARDS.map(({ id }) => id);

describe("collection routes", () => {
  it("shows a new account an empty collection and the default deck", async () => {
    const { token } = await server.signUp();

    expect(await collection(token)).toEqual({
      status: 200,
      body: { cards: [], deck: DEFAULT_DECK },
    });
  });

  it("shows an account the cards it created, and not those of another", async () => {
    const ada = await server.signUp("Ada");
    const eve = await server.signUp("Eve");
    await server.services.collection.add(ada.accountId, card("custom:a1"));
    await server.services.collection.add(ada.accountId, card("custom:a2"));
    await server.services.collection.add(eve.accountId, card("custom:e1"));

    expect((await collection(ada.token)).body.cards).toEqual([
      card("custom:a1"),
      card("custom:a2"),
    ]);
    expect((await collection(eve.token)).body.cards).toEqual([
      card("custom:e1"),
    ]);
  });

  it("saves a deck of game cards and created cards, in its order", async () => {
    const { accountId, token } = await server.signUp();
    await server.services.collection.add(accountId, card("custom:mine"));
    const deck = ["custom:mine", builtIn[3]!, builtIn[0]!];

    const saved = await saveDeck(token, deck);

    expect(saved).toEqual({
      status: 200,
      body: { cards: [card("custom:mine")], deck },
    });
    expect(await collection(token)).toEqual(saved);
    expect(await server.services.decks.find(accountId)).toEqual(deck);
  });

  it("accepts a full deck and refuses one card more", async () => {
    const { accountId, token } = await server.signUp();

    expect((await saveDeck(token, builtIn.slice(0, DECK_SIZE))).status).toBe(
      200,
    );
    const tooMany = await saveDeck(token, builtIn.slice(0, DECK_SIZE + 1));

    expect(tooMany).toEqual({
      status: 400,
      body: { error: COLLECTION_ERROR.deckInvalid },
    });
    // Le deck gardé n'a pas bougé.
    expect(await server.services.decks.find(accountId)).toEqual(
      builtIn.slice(0, DECK_SIZE),
    );
  });

  it.each([
    ["an empty deck", []],
    ["the same card twice", [builtIn[0]!, builtIn[0]!]],
    ["a card that does not exist", [builtIn[0]!, "custom:nobody"]],
  ])("refuses %s", async (_what, cardIds) => {
    const { accountId, token } = await server.signUp();

    expect(await saveDeck(token, cardIds)).toEqual({
      status: 400,
      body: { error: COLLECTION_ERROR.deckInvalid },
    });
    expect(await server.services.decks.find(accountId)).toBeNull();
  });

  it("refuses in a deck a card created by another account", async () => {
    const ada = await server.signUp("Ada");
    const eve = await server.signUp("Eve");
    await server.services.collection.add(ada.accountId, card("custom:hers"));

    expect((await saveDeck(eve.token, ["custom:hers"])).body).toEqual({
      error: COLLECTION_ERROR.deckInvalid,
    });
  });

  it.each([
    ["no card list", undefined],
    ["a card list that is not one", "fixture:spawn"],
    ["a card id that is not a string", [42]],
    ["more cards than any deck", Array(SAVE_DECK_MAX_CARDS + 1).fill("x")],
  ])("refuses a deck request with %s", async (_what, cardIds) => {
    const { accountId, token } = await server.signUp();

    expect((await saveDeck(token, cardIds)).status).toBe(400);
    expect(await server.services.decks.find(accountId)).toBeNull();
  });

  it("removes a created card, which leaves the deck too", async () => {
    const { accountId, token } = await server.signUp();
    await server.services.collection.add(accountId, card("custom:kept"));
    await server.services.collection.add(accountId, card("custom:gone"));
    await saveDeck(token, ["custom:gone", "custom:kept", builtIn[0]!]);

    const removed = await removeCard(token, "custom:gone");

    expect(removed).toEqual({
      status: 200,
      body: {
        cards: [card("custom:kept")],
        deck: ["custom:kept", builtIn[0]],
      },
    });
    expect(await collection(token)).toEqual(removed);
  });

  it("removes nothing for a card the account does not have", async () => {
    const ada = await server.signUp("Ada");
    const eve = await server.signUp("Eve");
    await server.services.collection.add(ada.accountId, card("custom:hers"));

    expect(await removeCard(eve.token, "custom:hers")).toEqual({
      status: 404,
      body: { error: COLLECTION_ERROR.cardNotFound },
    });
    // Ni pour une carte du jeu : elle n'est à personne.
    expect((await removeCard(ada.token, builtIn[0])).status).toBe(404);
    expect(await server.services.collection.list(ada.accountId)).toEqual([
      card("custom:hers"),
    ]);
  });

  it("refuses a removal request that names no card", async () => {
    const { token } = await server.signUp();

    expect((await removeCard(token, undefined)).status).toBe(400);
    expect((await removeCard(token, "")).status).toBe(400);
  });

  it.each([
    ["no token", undefined],
    ["a token nobody signed", "not-a-token"],
  ])("answers nothing to %s", async (_what, token) => {
    const refusal = {
      status: 401,
      body: { error: COLLECTION_ERROR.unauthorized },
    };

    expect(await collection(token)).toEqual(refusal);
    expect(await saveDeck(token, DEFAULT_DECK)).toEqual(refusal);
    expect(await removeCard(token, "custom:x")).toEqual(refusal);
  });

  it("answers that it cannot when its storage fails, without saying why", async () => {
    const { token } = await server.signUp();
    server.services.collection.list = async () => {
      throw new Error("connection refused at 10.0.0.5");
    };

    const reply = await collection(token);

    expect(reply).toEqual({
      status: 503,
      body: { error: COLLECTION_ERROR.unavailable },
    });
  });
});
