import { describe, expect, it } from "vitest";
import { BLIND_SEEDING_BEHAVIOR_ID } from "./behaviors";
import { CARD_DEFINITIONS } from "./cards/Card.catalog";
import type { CustomCardDraft } from "./cards/CustomCard";
import {
  BUILT_IN_CARDS,
  COLLECTION_SIZE,
  DECK_SIZE,
  DEFAULT_DECK,
  deckHasOpener,
  deckIssues,
  resolveDeck,
} from "./deck";
import { createMatchContent } from "./matchContent";

const OWN: CustomCardDraft = {
  id: "custom:own",
  label: "Mine",
  cells: [{ x: 0, y: 0, familyId: "flora" }],
};
const OTHER: CustomCardDraft = { ...OWN, id: "custom:other", label: "Other" };

const builtIn = BUILT_IN_CARDS.map(({ id }) => id);
/** Un deck plein, fait des premières cartes du jeu. */
const full = builtIn.slice(0, DECK_SIZE);

describe("built-in cards", () => {
  it("are the cards a match lets its players play", () => {
    expect(builtIn).toEqual(
      createMatchContent().cards.cards.map(({ id }) => id),
    );
    expect(builtIn.length).toBeGreaterThan(DECK_SIZE);
  });
});

describe("default deck", () => {
  it("is the starting hand of the game, and a deck", () => {
    expect(DEFAULT_DECK).toEqual(
      CARD_DEFINITIONS.filter(({ inStartingHand }) => inStartingHand).map(
        ({ id }) => id,
      ),
    );
    expect(deckIssues(DEFAULT_DECK, [])).toEqual([]);
    expect(deckHasOpener(DEFAULT_DECK)).toBe(true);
  });
});

describe("deckIssues", () => {
  it("accepts game cards and cards of the collection, up to the deck size", () => {
    expect(full).toHaveLength(DECK_SIZE);
    expect(deckIssues(full, [])).toEqual([]);
    expect(deckIssues([builtIn[0]!, OWN.id], [OWN])).toEqual([]);
  });

  it("refuses an empty deck", () => {
    expect(deckIssues([], [OWN])).toEqual(["empty"]);
  });

  it("refuses one card more than the deck size", () => {
    expect(deckIssues(builtIn.slice(0, DECK_SIZE + 1), [])).toEqual([
      "too-many-cards",
    ]);
  });

  it("refuses the same card twice", () => {
    expect(deckIssues([builtIn[0]!, builtIn[0]!], [])).toEqual([
      "duplicate-card",
    ]);
  });

  it("refuses a card that is neither of the game nor of the collection", () => {
    expect(deckIssues([OWN.id], [OTHER])).toEqual(["unknown-card"]);
    // Une carte du jeu que les joueurs ne jouent pas n'est pas connue non plus.
    const unplayable = CARD_DEFINITIONS.find(
      ({ id }) => !builtIn.includes(id),
    )!;
    expect(deckIssues([unplayable.id], [])).toEqual(["unknown-card"]);
  });

  it("names every issue at once", () => {
    const cards = [...builtIn.slice(0, DECK_SIZE), "nope", "nope"];
    expect(deckIssues(cards, [])).toEqual([
      "too-many-cards",
      "duplicate-card",
      "unknown-card",
    ]);
  });
});

describe("resolveDeck", () => {
  it("gives the default deck to an account that never composed one", () => {
    expect(resolveDeck(null, [OWN])).toEqual({
      cardIds: DEFAULT_DECK,
      createdCards: [],
    });
  });

  it("gives the saved deck, with the created cards it names and no other", () => {
    expect(resolveDeck([OWN.id, builtIn[1]!], [OTHER, OWN])).toEqual({
      cardIds: [OWN.id, builtIn[1]!],
      createdCards: [OWN],
    });
  });

  it("drops the cards that no longer exist", () => {
    expect(resolveDeck([OWN.id, "gone", builtIn[0]!], [])).toEqual({
      cardIds: [builtIn[0]!],
      createdCards: [],
    });
  });

  it("falls back to the default deck when nothing is left of the saved one", () => {
    expect(resolveDeck([OWN.id], [])).toEqual({
      cardIds: DEFAULT_DECK,
      createdCards: [],
    });
    expect(resolveDeck([], [OWN])).toEqual({
      cardIds: DEFAULT_DECK,
      createdCards: [],
    });
  });

  it("never gives more cards than a deck holds, nor the same card twice", () => {
    const saved = [builtIn[0]!, ...builtIn, ...builtIn];
    expect(resolveDeck(saved, []).cardIds).toEqual(full);
  });
});

describe("deckHasOpener", () => {
  it("tells whether a card of the deck can be played away from any ally", () => {
    const openers = createMatchContent()
      .cards.cards.filter(({ behaviors }) =>
        behaviors.some(
          ({ behaviorId }) => behaviorId === BLIND_SEEDING_BEHAVIOR_ID,
        ),
      )
      .map(({ id }) => id);
    const others = builtIn.filter((id) => !openers.includes(id));
    expect(openers.length).toBeGreaterThan(0);
    expect(others.length).toBeGreaterThan(0);

    expect(deckHasOpener([others[0]!, openers[0]!])).toBe(true);
    expect(deckHasOpener(others)).toBe(false);
    expect(deckHasOpener([OWN.id])).toBe(false);
  });
});

describe("collection size", () => {
  it("holds at least a deck of created cards", () => {
    expect(COLLECTION_SIZE).toBeGreaterThanOrEqual(DECK_SIZE);
  });
});
