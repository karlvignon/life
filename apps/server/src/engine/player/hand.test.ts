import { describe, expect, it } from "vitest";
import type { CardId } from "@/shared/content/cards/Card.type";
import { BLUE_TEAM_ID } from "@/shared/content/roster";
import { addToHand, isInHand, removeFromHand } from "./hand";
import { createPlayer } from "./player";

const START = "mushroom:start";
const CELL = "mushroom:cell";
const TREE = "tree:start";

const playerHolding = (hand: ReadonlyArray<CardId> = []) =>
  createPlayer("a", { teamId: BLUE_TEAM_ID }, hand);

describe("player hand", () => {
  it("starts empty or with the given cards, in order", () => {
    expect(playerHolding().hand).toEqual([]);
    expect(playerHolding([START, CELL]).hand).toEqual([START, CELL]);
    // Une carte donnée deux fois n'y figure qu'une fois.
    expect(playerHolding([START, CELL, START]).hand).toEqual([START, CELL]);
  });

  it("adds a card at the end of the hand, once", () => {
    const player = playerHolding([START]);

    addToHand(player, TREE);
    addToHand(player, CELL);
    expect(player.hand).toEqual([START, TREE, CELL]);
    expect(isInHand(player, TREE)).toBe(true);

    // Déjà en main : rien ne change.
    addToHand(player, TREE);
    expect(player.hand).toEqual([START, TREE, CELL]);
  });

  it("removes a card by id", () => {
    const player = playerHolding([START, CELL]);

    removeFromHand(player, START);
    expect(player.hand).toEqual([CELL]);
    expect(isInHand(player, START)).toBe(false);

    // Absente de la main : rien ne change.
    removeFromHand(player, START);
    removeFromHand(player, "unknown");
    expect(player.hand).toEqual([CELL]);
  });

  it("does not let its card list be edited from outside", () => {
    const player = playerHolding([START]);

    // Une liste déjà lue ne change pas quand la main change.
    const before = player.hand;
    addToHand(player, TREE);
    expect(before).toEqual([START]);
    const afterAdd = player.hand;
    removeFromHand(player, START);
    expect(afterAdd).toEqual([START, TREE]);

    // La main ne garde pas la liste qu'on lui a donnée.
    const given = [START];
    const other = playerHolding(given);
    given.push(CELL);
    expect(other.hand).toEqual([START]);
  });

  it("is plain serializable data", () => {
    const player = playerHolding([START, CELL]);

    expect(JSON.parse(JSON.stringify(player))).toEqual(player);
  });
});
