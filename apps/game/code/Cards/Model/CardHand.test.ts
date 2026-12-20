import { describe, expect, it } from "vitest";
import { createEssenceCatalog } from "../../Plants/main";
import { CardCatalog } from "../Resources/CardCatalog.resource";
import { CardHand } from "./CardHand";

function setup() {
  const catalog = new CardCatalog(createEssenceCatalog());
  return {
    start: catalog.getCard("mushroom:start")!,
    cell: catalog.getCard("mushroom:cell")!,
    tree: catalog.getCard("tree:start")!,
  };
}

describe("CardHand", () => {
  it("starts empty or with the given cards, in order", () => {
    const { cell, start } = setup();

    expect(new CardHand().cards).toEqual([]);
    const hand = new CardHand([start, cell]);
    expect(hand.cards).toEqual([start, cell]);
    expect(hand.size).toBe(2);
    expect(hand.revision).toBe(0);
  });

  it("adds a card at the end of the hand, once", () => {
    const { cell, start, tree } = setup();
    const hand = new CardHand([start]);

    expect(hand.add(tree)).toBe(true);
    expect(hand.add(cell)).toBe(true);
    expect(hand.cards.map(({ id }) => id)).toEqual([
      "mushroom:start",
      "tree:start",
      "mushroom:cell",
    ]);
    expect(hand.has("tree:start")).toBe(true);
    expect(hand.get("tree:start")).toBe(tree);
    expect(hand.revision).toBe(2);

    // Déjà en main : rien ne change.
    expect(hand.add(tree)).toBe(false);
    expect(hand.size).toBe(3);
    expect(hand.revision).toBe(2);
  });

  it("removes a card by id", () => {
    const { cell, start } = setup();
    const hand = new CardHand([start, cell]);

    expect(hand.remove("mushroom:start")).toBe(true);
    expect(hand.cards).toEqual([cell]);
    expect(hand.has("mushroom:start")).toBe(false);
    expect(hand.get("mushroom:start")).toBeUndefined();
    expect(hand.revision).toBe(1);

    // Absente de la main : rien ne change.
    expect(hand.remove("mushroom:start")).toBe(false);
    expect(hand.remove("unknown")).toBe(false);
    expect(hand.revision).toBe(1);
  });

  it("does not let its card list be edited from outside", () => {
    const { cell, start } = setup();
    const hand = new CardHand([start]);

    (hand.cards as unknown[]).push(cell);
    expect(hand.cards).toEqual([start]);
  });
});
