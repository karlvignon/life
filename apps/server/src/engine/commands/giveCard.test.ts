import { describe, expect, it } from "vitest";
import { cardCopyId } from "@/shared/content/cards/CardCopy";
import { FLORA_CELL_CARD } from "@/shared/content/cards/Flora/cell.card";
import { LOOT_CARDS } from "@/shared/content/cards/Loot/loot.cards";
import { MAXIMUM_CARD_CAPACITY } from "@/shared/content/loots";
import type { GameEngine } from "../engine";
import {
  BLUE_PLAYER,
  createTestEngine,
  RED_PLAYER,
  rejectionOf,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { Command } from "../types";

const MODEL = LOOT_CARDS[0]!.id;
const copy = (capacity: number, number: number) =>
  cardCopyId({ modelId: MODEL, capacity, number });

const give = (
  cardId: string,
  capacity = 1,
  playerId = BLUE_PLAYER,
): Command => ({
  type: "giveCard",
  commandId: "give",
  playerId,
  cardId,
  capacity,
});
const remove = (cardId: string, playerId = BLUE_PLAYER): Command => ({
  type: "removeCard",
  commandId: "remove",
  playerId,
  cardId,
});

const setup = () => createTestEngine({ initialHand: [FLORA_CELL_CARD.id] });
const player = (engine: GameEngine, id = BLUE_PLAYER) =>
  engine.state.players.get(id)!;

describe("giveCard", () => {
  it("adds a new card to the player's hand each time, and nowhere else", () => {
    const engine = setup();
    const before = structuredClone(engine.state);

    const { rejections } = stepWithoutCycle(engine, [
      give(MODEL),
      give(MODEL, 2),
      give(MODEL, 2),
    ]);

    expect(rejections).toEqual([]);
    expect(player(engine).hand).toEqual([
      FLORA_CELL_CARD.id,
      copy(1, 1),
      copy(2, 2),
      copy(2, 3),
    ]);
    expect(player(engine, RED_PLAYER)).toEqual(before.players.get(RED_PLAYER));
    // Les pickups gardent tout ce qu'ils peuvent donner.
    expect(engine.state.loots).toEqual(before.loots);
  });

  it("refuses what is not a behavior card, a capacity no card has, and an unknown player", () => {
    const engine = setup();
    expect(rejectionOf(engine, give(FLORA_CELL_CARD.id))).toBe(
      "CARD_NOT_BEHAVIOR",
    );
    expect(rejectionOf(engine, give("no-such-card"))).toBe("CARD_UNKNOWN");
    expect(rejectionOf(engine, give(MODEL, MAXIMUM_CARD_CAPACITY + 1))).toBe(
      "CARD_CAPACITY_INVALID",
    );
    expect(rejectionOf(engine, give(MODEL, 1, "nobody"))).toBe(
      "PLAYER_NOT_FOUND",
    );
  });
});

describe("removeCard", () => {
  it("takes one behavior card out of the hand, and leaves its twin", () => {
    const engine = setup();
    stepWithoutCycle(engine, [give(MODEL), give(MODEL)]);
    const { loots } = structuredClone(engine.state);

    const { rejections } = stepWithoutCycle(engine, [remove(copy(1, 1))]);

    expect(rejections).toEqual([]);
    expect(player(engine).hand).toEqual([FLORA_CELL_CARD.id, copy(1, 2)]);
    expect(engine.state.loots).toEqual(loots);
    // Un numéro ne ressert pas.
    stepWithoutCycle(engine, [give(MODEL)]);
    expect(player(engine).hand).toContain(copy(1, 3));
  });

  it("refuses any other card, one the player does not hold, and an unknown player", () => {
    const engine = setup();
    stepWithoutCycle(engine, [give(MODEL)]);
    expect(rejectionOf(engine, remove(FLORA_CELL_CARD.id))).toBe(
      "CARD_NOT_BEHAVIOR",
    );
    expect(rejectionOf(engine, remove(copy(1, 1), RED_PLAYER))).toBe(
      "CARD_NOT_IN_HAND",
    );
    expect(rejectionOf(engine, remove(copy(1, 1), "nobody"))).toBe(
      "PLAYER_NOT_FOUND",
    );
  });
});
