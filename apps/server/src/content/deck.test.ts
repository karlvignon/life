import { describe, expect, it } from "vitest";
import { CARD_DEFINITIONS } from "./cards/Card.catalog";
import { FIXTURE_SPAWN_CARD } from "./cards/Fixture/spawn.card";
import { SPORE_TRAIL_CARD } from "./cards/Flora/spore-trail.card";
import type { CustomCardDraft } from "./cards/CustomCard";
import {
  BUILT_IN_CARDS,
  COLLECTION_SIZE,
  DECK_SIZE,
  DEFAULT_DECK,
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
  it("are the cards a match lets its players play, fixtures aside", () => {
    const playable = createMatchContent().cards.cards;

    expect(builtIn).toEqual(
      playable
        .filter(({ familyId }) => familyId !== FIXTURE_SPAWN_CARD.familyId)
        .map(({ id }) => id),
    );
    expect(builtIn.length).toBeGreaterThan(DECK_SIZE);
    // Le spawn de chacun est posé par la partie : sa carte n'est à personne.
    expect(playable.map(({ id }) => id)).toContain(FIXTURE_SPAWN_CARD.id);
    expect(builtIn).not.toContain(FIXTURE_SPAWN_CARD.id);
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
    expect(DEFAULT_DECK).not.toContain(FIXTURE_SPAWN_CARD.id);
    expect(DEFAULT_DECK).toContain(SPORE_TRAIL_CARD.id);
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

  it("drops a spawn card kept from before the match placed the spawns", () => {
    expect(deckIssues([FIXTURE_SPAWN_CARD.id], [])).toEqual(["unknown-card"]);
    expect(
      resolveDeck([FIXTURE_SPAWN_CARD.id, builtIn[0]!], []).cardIds,
    ).toEqual([builtIn[0]]);
  });

  it("never gives more cards than a deck holds, nor the same card twice", () => {
    const saved = [builtIn[0]!, ...builtIn, ...builtIn];
    expect(resolveDeck(saved, []).cardIds).toEqual(full);
  });
});

describe("collection size", () => {
  it("holds at least a deck of created cards", () => {
    expect(COLLECTION_SIZE).toBeGreaterThanOrEqual(DECK_SIZE);
  });
});
