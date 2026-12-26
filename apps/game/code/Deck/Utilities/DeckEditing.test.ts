import { describe, expect, it } from "vitest";
import { BUILT_IN_CARDS, DECK_SIZE } from "@/server/src/content/deck";
import { sameDeck, toggleDeckCard } from "./DeckEditing";

const ids = BUILT_IN_CARDS.map(({ id }) => id);

describe("toggleDeckCard", () => {
  it("adds a card at the end of the deck", () => {
    expect(toggleDeckCard([ids[0]!], ids[1]!)).toEqual([ids[0], ids[1]]);
  });

  it("takes out a card that was in the deck, keeping the order of the others", () => {
    expect(toggleDeckCard([ids[0]!, ids[1]!, ids[2]!], ids[1]!)).toEqual([
      ids[0],
      ids[2],
    ]);
  });

  it("fills the deck up to its size, and adds nothing beyond", () => {
    const almost = ids.slice(0, DECK_SIZE - 1);
    const full = toggleDeckCard(almost, ids[DECK_SIZE - 1]!);

    expect(full).toEqual(ids.slice(0, DECK_SIZE));
    expect(toggleDeckCard(full, ids[DECK_SIZE]!)).toEqual(full);
    // Une carte s'en retire encore.
    expect(toggleDeckCard(full, ids[0]!)).toEqual(ids.slice(1, DECK_SIZE));
  });
});

describe("sameDeck", () => {
  it("compares the cards and their order", () => {
    expect(sameDeck([ids[0]!, ids[1]!], [ids[0]!, ids[1]!])).toBe(true);
    expect(sameDeck([ids[0]!, ids[1]!], [ids[1]!, ids[0]!])).toBe(false);
    expect(sameDeck([ids[0]!], [ids[0]!, ids[1]!])).toBe(false);
    expect(sameDeck([], [])).toBe(true);
  });
});
