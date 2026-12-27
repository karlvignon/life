import { describe, expect, it } from "vitest";
import { createCardHand, isCardInHand, isOwnCard } from "./CardHand";

const START = "mushroom:start";
const CELL = "mushroom:cell";

describe("CardHand", () => {
  it("starts empty or with the given cards, in order", () => {
    expect(createCardHand().cardIds).toEqual([]);
    const hand = createCardHand([START, CELL]);
    expect(hand.cardIds).toEqual([START, CELL]);
    expect(hand.revision).toBe(0);
    // Une carte donnée deux fois n'y figure qu'une fois.
    expect(createCardHand([START, CELL, START]).cardIds).toEqual([START, CELL]);
  });

  it("starts with no card created during the game", () => {
    const hand = createCardHand([START, CELL]);

    expect(hand.ownCardIds).toEqual([]);
    expect(isOwnCard(hand, START)).toBe(false);
    expect(isOwnCard({ ...hand, ownCardIds: [CELL] }, CELL)).toBe(true);
  });

  it("does not let its card list be edited from outside", () => {
    const hand = createCardHand([START]);

    expect(() => (hand.cardIds as string[]).push(CELL)).toThrow(TypeError);
    expect(hand.cardIds).toEqual([START]);
    expect(isCardInHand(hand, START)).toBe(true);
    expect(isCardInHand(hand, CELL)).toBe(false);
  });

  it("is plain serializable data", () => {
    const hand = createCardHand([START, CELL]);

    expect(JSON.parse(JSON.stringify(hand))).toEqual(hand);
  });
});
