import { describe, expect, it } from "vitest";
import {
  addCardToHand,
  createCardHand,
  isCardInHand,
  removeCardFromHand,
} from "./CardHand";

const START = "mushroom:start";
const CELL = "mushroom:cell";
const TREE = "tree:start";

describe("CardHand", () => {
  it("starts empty or with the given cards, in order", () => {
    expect(createCardHand().cardIds).toEqual([]);
    const hand = createCardHand([START, CELL]);
    expect(hand.cardIds).toEqual([START, CELL]);
    expect(hand.revision).toBe(0);
    // Une carte donnée deux fois n'y figure qu'une fois.
    expect(createCardHand([START, CELL, START]).cardIds).toEqual([START, CELL]);
  });

  it("adds a card at the end of the hand, once", () => {
    const hand = createCardHand([START]);

    expect(addCardToHand(hand, TREE)).toBe(true);
    expect(addCardToHand(hand, CELL)).toBe(true);
    expect(hand.cardIds).toEqual([START, TREE, CELL]);
    expect(isCardInHand(hand, TREE)).toBe(true);
    expect(hand.revision).toBe(2);

    // Déjà en main : rien ne change.
    expect(addCardToHand(hand, TREE)).toBe(false);
    expect(hand.cardIds).toHaveLength(3);
    expect(hand.revision).toBe(2);
  });

  it("removes a card by id", () => {
    const hand = createCardHand([START, CELL]);

    expect(removeCardFromHand(hand, START)).toBe(true);
    expect(hand.cardIds).toEqual([CELL]);
    expect(isCardInHand(hand, START)).toBe(false);
    expect(hand.revision).toBe(1);

    // Absente de la main : rien ne change.
    expect(removeCardFromHand(hand, START)).toBe(false);
    expect(removeCardFromHand(hand, "unknown")).toBe(false);
    expect(hand.revision).toBe(1);
  });

  it("does not let its card list be edited from outside", () => {
    const hand = createCardHand([START]);

    expect(() => (hand.cardIds as string[]).push(CELL)).toThrow(TypeError);
    expect(hand.cardIds).toEqual([START]);

    // Une liste déjà lue ne change pas quand la main change.
    const before = hand.cardIds;
    addCardToHand(hand, TREE);
    expect(before).toEqual([START]);
  });

  it("is plain serializable data", () => {
    const hand = createCardHand([START, CELL]);

    expect(JSON.parse(JSON.stringify(hand))).toEqual(hand);
  });
});
