import { describe, expect, it } from "vitest";
import { CARD_POWERS } from "@/shared/content/cards/CardPower";
import { LOOT_CARDS } from "@/shared/content/cards/Loot/loot.cards";
import { FLORA_CELL_CARD } from "@/shared/content/cards/Flora/cell.card";
import { BLUE_TEAM_ID } from "@/shared/content/roster";
import { BLUE_PLAYER, createTestEngine, RED_PLAYER } from "../Testing/fixtures";
import { drawIndex, lootPoolOf } from "./loots";
import { addLoot, drawLoot } from "./pools";

const LOOT_IDS = LOOT_CARDS.map(({ id }) => id);
const FAMILIES = [...new Set(CARD_POWERS.flatMap((power) => power.familyIds))];
/** Cartes de loot dont le pouvoir accepte cette famille. */
const lootsOf = (familyId: string) =>
  CARD_POWERS.filter((power) => power.familyIds.includes(familyId)).map(
    ({ id }) => `loot:${id}`,
  );
const idsOf = (pool: ReturnType<typeof lootPoolOf>) =>
  pool.map(({ cardId }) => cardId);

describe("loot pools", () => {
  it("hold every loot card of the game by default, one pool per player", () => {
    const { state } = createTestEngine();

    for (const playerId of [BLUE_PLAYER, RED_PLAYER]) {
      expect(idsOf(lootPoolOf(state.loots, playerId))).toEqual(LOOT_IDS);
      const { hand } = state.players.get(playerId)!;
      expect(hand.filter((id) => LOOT_IDS.includes(id))).toEqual([]);
    }
    drawLoot(state, BLUE_PLAYER, FAMILIES);
    expect(idsOf(lootPoolOf(state.loots, RED_PLAYER))).toEqual(LOOT_IDS);
  });

  it("hold what the player is given instead", () => {
    const engine = createTestEngine();
    engine.addPlayer("p3", { teamId: BLUE_TEAM_ID, loots: [LOOT_IDS[1]!] });

    expect(idsOf(lootPoolOf(engine.state.loots, "p3"))).toEqual([LOOT_IDS[1]]);
  });

  it("take the loots an event adds, but only single-use cards", () => {
    const { state } = createTestEngine();

    addLoot(state, BLUE_PLAYER, LOOT_IDS[0]!);

    expect(idsOf(lootPoolOf(state.loots, BLUE_PLAYER))).toEqual([
      ...LOOT_IDS,
      LOOT_IDS[0],
    ]);
    const before = structuredClone(state);
    expect(() => addLoot(state, BLUE_PLAYER, FLORA_CELL_CARD.id)).toThrow(
      /not consumable/,
    );
    expect(() => addLoot(state, BLUE_PLAYER, "nope")).toThrow(/Unknown loot/);
    expect(() => addLoot(state, "nobody", LOOT_IDS[0]!)).toThrow(
      /Unknown player/,
    );
    expect(state).toEqual(before);
  });
});

describe("drawLoot", () => {
  it("empties the pool, one loot at a time, each only once", () => {
    const { state } = createTestEngine();

    const drawn = LOOT_IDS.map(
      () => drawLoot(state, BLUE_PLAYER, FAMILIES)?.cardId,
    );

    expect([...drawn].sort()).toEqual([...LOOT_IDS].sort());
    expect(lootPoolOf(state.loots, BLUE_PLAYER)).toEqual([]);
    expect(drawLoot(state, BLUE_PLAYER, FAMILIES)).toBeNull();
  });

  it("removes one copy of a loot the pool holds twice", () => {
    const { state } = createTestEngine();
    const cardId = LOOT_IDS[0]!;
    state.loots.pools.set(BLUE_PLAYER, [{ cardId }, { cardId }]);

    drawLoot(state, BLUE_PLAYER, FAMILIES);

    expect(lootPoolOf(state.loots, BLUE_PLAYER)).toEqual([{ cardId }]);
  });

  it("leaves in the pool a card the player already holds", () => {
    const { state } = createTestEngine();
    const [held, free] = LOOT_IDS as [string, string];
    state.players.get(BLUE_PLAYER)!.hand = [held];
    state.loots.pools.set(BLUE_PLAYER, [{ cardId: held }, { cardId: free }]);

    expect(drawLoot(state, BLUE_PLAYER, FAMILIES)).toEqual({ cardId: free });
    expect(drawLoot(state, BLUE_PLAYER, FAMILIES)).toBeNull();
    expect(lootPoolOf(state.loots, BLUE_PLAYER)).toEqual([{ cardId: held }]);
  });

  it.each(FAMILIES)("only gives what comes from the family: %s", (familyId) => {
    const { state } = createTestEngine();
    const expected = lootsOf(familyId);

    const drawn = expected.map(
      () => drawLoot(state, BLUE_PLAYER, [familyId])?.cardId,
    );

    // Un pouvoir que plusieurs familles acceptent vient de chacune d'elles.
    expect([...drawn].sort()).toEqual([...expected].sort());
    const left = lootPoolOf(state.loots, BLUE_PLAYER);
    expect(idsOf(left)).toEqual(LOOT_IDS.filter((id) => !drawn.includes(id)));
    expect(drawLoot(state, BLUE_PLAYER, [familyId])).toBeNull();
    expect(lootPoolOf(state.loots, BLUE_PLAYER)).toEqual(left);
  });
});

describe("drawIndex", () => {
  const draws = (seed: number) => {
    const { loots } = createTestEngine().state;
    loots.seed = seed;
    return Array.from({ length: 200 }, () => drawIndex(loots, 5));
  };

  it("repeats itself for the same seed, and reaches every rank", () => {
    expect(draws(7)).toEqual(draws(7));
    expect(draws(7)).not.toEqual(draws(8));
    expect([...new Set(draws(7))].sort()).toEqual([0, 1, 2, 3, 4]);
  });
});
