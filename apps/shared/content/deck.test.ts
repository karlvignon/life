import { describe, expect, it } from "vitest";
import { CARD_DEFINITIONS } from "./cards/Card.catalog";
import { FIXTURE_SPAWN_CARD } from "./cards/Fixture/spawn.card";
import { isCardPlayableOn } from "./cards/CardPatterns";
import {
  BUILT_IN_CARDS,
  COLLECTION_SIZE,
  collectionCardDraft,
  collectionCardOf,
  DECK_SIZE,
  deckEntry,
  DEFAULT_DECK,
  deckIssues,
  drawingOf,
  drawnGridKinds,
  resolveDeck,
  type CardDrawing,
  type CollectionCard,
} from "./deck";
import { GRID_KINDS } from "./map/mapGrid";
import { createMatchContent } from "./matchContent";

const ONE_CELL: CardDrawing = [{ x: 0, y: 0, familyId: "flora" }];
const TWO_CELLS: CardDrawing = [
  { x: 0, y: 0, familyId: "flora" },
  { x: 1, y: 0, familyId: "flora" },
];
const OTHER_CELLS: CardDrawing = [
  { x: 0, y: 0, familyId: "mushroom" },
  { x: 0, y: 1, familyId: "mushroom" },
];

const OWN: CollectionCard = {
  id: "custom:own",
  label: "Mine",
  drawings: { square: ONE_CELL },
};
const OTHER: CollectionCard = { ...OWN, id: "custom:other", label: "Other" };
/** Des cartes de plusieurs cellules : chaque dessin ne vaut que sur sa grille. */
const ON_SQUARE: CollectionCard = {
  id: "custom:on-square",
  label: "On square",
  drawings: { square: TWO_CELLS },
};
const ON_HEX: CollectionCard = {
  id: "custom:on-hex",
  label: "On hex",
  drawings: { hex: TWO_CELLS },
};
const ON_BOTH: CollectionCard = {
  id: "custom:on-both",
  label: "On both",
  drawings: { square: TWO_CELLS, hex: OTHER_CELLS },
};

const builtIn = BUILT_IN_CARDS.map(({ id }) => id);
/** Un deck plein, fait des premières cartes du jeu. */
const full = builtIn.slice(0, DECK_SIZE);

describe("built-in cards", () => {
  it("are the cards a match lets its players play, fixtures and loots aside", () => {
    const playable = createMatchContent().cards.cards;

    expect(builtIn).toEqual(
      playable
        .filter(
          ({ familyId, loot }) =>
            familyId !== FIXTURE_SPAWN_CARD.familyId && !loot,
        )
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

describe("collection card", () => {
  it("is kept from a drawing under the grid it was drawn on", () => {
    const draft = { id: "custom:new", label: "New", cells: TWO_CELLS };

    expect(collectionCardOf(draft, "hex")).toEqual({
      id: draft.id,
      label: draft.label,
      drawings: { hex: TWO_CELLS },
    });
  });

  it("names the grids it has a drawing of its own for", () => {
    expect(drawnGridKinds(ON_SQUARE)).toEqual(["square"]);
    expect(drawnGridKinds(ON_HEX)).toEqual(["hex"]);
    expect(drawnGridKinds(ON_BOTH)).toEqual(GRID_KINDS);
  });

  it("plays on a grid the drawing made for it, and no other", () => {
    expect(drawingOf(ON_BOTH, "square")).toBe(TWO_CELLS);
    expect(drawingOf(ON_BOTH, "hex")).toBe(OTHER_CELLS);
    expect(drawingOf(ON_SQUARE, "hex")).toBeUndefined();
    expect(drawingOf(ON_HEX, "square")).toBeUndefined();
  });

  it("plays a one-cell drawing on every grid", () => {
    for (const gridKind of GRID_KINDS) {
      expect(drawingOf(OWN, gridKind)).toBe(ONE_CELL);
    }
    // Son propre dessin passe avant celui d'une cellule fait ailleurs.
    const both = { ...OWN, drawings: { square: ONE_CELL, hex: TWO_CELLS } };
    expect(drawingOf(both, "hex")).toBe(TWO_CELLS);
  });

  it("enters a game as the draft of its drawing for the grid of that game", () => {
    expect(collectionCardDraft(ON_BOTH, "hex")).toEqual({
      id: ON_BOTH.id,
      label: ON_BOTH.label,
      cells: OTHER_CELLS,
    });
    expect(collectionCardDraft(ON_SQUARE, "hex")).toBeUndefined();
  });
});

describe("deckEntry", () => {
  const deck = (cardIds: ReadonlyArray<string>) =>
    resolveDeck(cardIds, [OWN, ON_SQUARE, ON_HEX, ON_BOTH]);

  it("brings every card of the deck to a game they all play in", () => {
    const cardIds = [builtIn[0]!, OWN.id, ON_SQUARE.id, ON_BOTH.id];

    expect(deckEntry(deck(cardIds), "square")).toEqual({
      hand: cardIds,
      cards: [
        collectionCardDraft(OWN, "square"),
        collectionCardDraft(ON_SQUARE, "square"),
        collectionCardDraft(ON_BOTH, "square"),
      ],
    });
  });

  it("leaves out the created cards with no drawing for the grid of the game", () => {
    const cardIds = [ON_SQUARE.id, OWN.id, ON_HEX.id, ON_BOTH.id];

    expect(deckEntry(deck(cardIds), "hex")).toEqual({
      hand: [OWN.id, ON_HEX.id, ON_BOTH.id],
      cards: [
        collectionCardDraft(OWN, "hex"),
        collectionCardDraft(ON_HEX, "hex"),
        collectionCardDraft(ON_BOTH, "hex"),
      ],
    });
    expect(deckEntry(deck(cardIds), "square").hand).toEqual([
      ON_SQUARE.id,
      OWN.id,
      ON_BOTH.id,
    ]);
  });

  it.each(GRID_KINDS)(
    "brings to a %s game the game cards that have a pattern for it, and no other",
    (gridKind) => {
      // Toutes les cartes du jeu, plus qu'un deck n'en tient : seul le tri
      // par grille est regardé ici.
      const every = { cardIds: builtIn, createdCards: [] };

      expect(deckEntry(every, gridKind).hand).toEqual(
        BUILT_IN_CARDS.filter((definition) =>
          isCardPlayableOn(definition, gridKind),
        ).map(({ id }) => id),
      );
    },
  );

  it("falls back to the default deck when no card of the deck plays on the grid", () => {
    expect(deckEntry(deck([ON_SQUARE.id]), "hex")).toEqual({
      hand: DEFAULT_DECK,
      cards: [],
    });
  });

  it.each(GRID_KINDS)("plays the whole default deck on a %s grid", (kind) => {
    expect(deckEntry(resolveDeck(null, []), kind).hand).toEqual(DEFAULT_DECK);
  });
});

describe("collection size", () => {
  it("holds at least a deck of created cards", () => {
    expect(COLLECTION_SIZE).toBeGreaterThanOrEqual(DECK_SIZE);
  });
});
