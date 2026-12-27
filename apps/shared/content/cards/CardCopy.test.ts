import { describe, expect, it } from "vitest";
import { MAXIMUM_CARD_CAPACITY } from "../loots";
import { createMatchContent } from "../matchContent";
import { deckIssues } from "../deck";
import { cardCopyId, cardCopySignature, parseCardCopyId } from "./CardCopy";
import { FLORA_CELL_CARD } from "./Flora/cell.card";
import { LOOT_CARDS } from "./Loot/loot.cards";

const MODEL = LOOT_CARDS[0]!.id;

describe("the identifier of a card copy", () => {
  it("says its model, its capacity and its number", () => {
    const copy = { modelId: MODEL, capacity: 2, number: 7 };
    expect(parseCardCopyId(cardCopyId(copy))).toEqual(copy);
  });

  it("has a signature that capacity is part of, and the number is not", () => {
    const signature = (capacity: number) =>
      cardCopySignature({ modelId: MODEL, capacity });
    expect(signature(1)).not.toBe(signature(2));
    for (const number of [1, 2]) {
      expect(cardCopyId({ modelId: MODEL, capacity: 2, number })).toContain(
        signature(2),
      );
    }
  });

  it.each([MODEL, `${MODEL}:2`, `${MODEL}:0#1`, `${MODEL}:02#1`, "custom:a#1"])(
    "is not read in %s",
    (id) => expect(parseCardCopyId(id)).toBeNull(),
  );
});

describe("a card copy in the catalog", () => {
  it("is made from its identifier, and never listed", () => {
    const { cards } = createMatchContent();
    const listed = [...cards.cards];
    const model = cards.getCard(MODEL)!;
    const id = cardCopyId({ modelId: MODEL, capacity: 2, number: 1 });

    const copy = cards.getCard(id)!;

    expect(copy).toMatchObject({ id, modelId: MODEL, capacity: 2 });
    expect(copy.graft).toEqual(model.graft);
    expect(copy.consumable).toBe(true);
    expect(copy.staminaCost).toBe(model.staminaCost * 2);
    expect(cards.getCard(id)).toBe(copy);
    expect(cards.cards).toEqual(listed);
    expect(deckIssues([id], [])).toEqual(["unknown-card"]);
  });

  it("exists only for behavior cards, up to the largest capacity", () => {
    const { cards } = createMatchContent();
    const copyOf = (modelId: string, capacity: number) =>
      cards.getCard(cardCopyId({ modelId, capacity, number: 1 }));
    expect(copyOf(MODEL, MAXIMUM_CARD_CAPACITY)).toBeDefined();
    expect(copyOf(MODEL, MAXIMUM_CARD_CAPACITY + 1)).toBeUndefined();
    expect(copyOf(FLORA_CELL_CARD.id, 1)).toBeUndefined();
    expect(copyOf("nope", 1)).toBeUndefined();
  });

  it("leaves every card of the game at a capacity of 1", () => {
    for (const card of createMatchContent().cards.cards) {
      expect(card.capacity).toBe(1);
    }
  });
});
