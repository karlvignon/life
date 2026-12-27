import { describe, expect, it } from "vitest";
import { CARD_COST } from "@/shared/content/cards/CardCostTable";
import {
  cardPowersOf,
  EXPLOSIVE_DAMAGE,
  EXPLOSIVE_POWER,
  GUARDIAN_POWER,
  POISON_DAMAGE,
  POISON_POWER,
  SILENCER_POWER,
  VITALITY_POWER,
  type CardPowerDefinition,
} from "@/shared/content/cards/CardPower";
import { LOOT_CARDS } from "@/shared/content/cards/Loot/loot.cards";
import { GRID_KINDS } from "@/shared/content/map/mapGrid";
import { NEUTRAL_PLAYER_ID } from "@/shared/content/players";
import { RED_TEAM_ID } from "@/shared/content/roster";
import { NEUTRAL_TEAM_ID } from "@/shared/content/teams";
import { currentAttribute, currentTileAttribute } from "../attributes/current";
import { cellAt, removeCell, type CellSeed } from "../board/board";
import { matchContent } from "../content";
import type { GameEngine } from "../engine";
import {
  BLUE_PLAYER,
  createTestEngine,
  lifeAt,
  RED_PLAYER,
  rejectionOf,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
  type TestMatchOptions,
} from "../Testing/fixtures";
import type { Command } from "../types";

const TARGET = { x: 3, y: 3 };
const RED = { playerId: RED_PLAYER, teamId: RED_TEAM_ID };
const NOBODY = { playerId: NEUTRAL_PLAYER_ID, teamId: NEUTRAL_TEAM_ID };

/** La carte behavior de ce pouvoir. */
const cardOf = ({ id }: CardPowerDefinition) =>
  LOOT_CARDS.find(({ graft }) => graft?.powerId === id)!.id;

const setup = (options: TestMatchOptions = {}): GameEngine =>
  createTestEngine({ initialHand: LOOT_CARDS.map(({ id }) => id), ...options });

/** Une plante d'une famille, prise parmi celles du jeu, sans évolution. */
function plant(
  engine: GameEngine,
  familyId: string,
  cell: Partial<CellSeed> = {},
) {
  const family = matchContent(engine.state).cards.families.find(
    ({ id }) => id === familyId,
  )!;
  return spawnCells(engine, [
    { ...TARGET, essenceId: family.essence.id, ...cell },
  ])[0]!;
}

const graft = (
  power: CardPowerDefinition,
  at: { x: number; y: number } = TARGET,
): Command => ({
  type: "playCard",
  playerId: BLUE_PLAYER,
  commandId: "c1",
  cardId: cardOf(power),
  ...at,
  rotation: 0,
});

const powersOn = (engine: GameEngine, { x, y } = TARGET) =>
  cellAt(engine.state.board, x, y)!.behaviors.map(
    ({ behaviorId }) => behaviorId,
  );

describe.each(GRID_KINDS)("a behavior card on a %s grid", (kind) => {
  const map = { gridKind: kind };

  it.each(
    cardPowersOf(kind).flatMap((power) =>
      power.familyIds.map((familyId) => ({ power, familyId, name: power.id })),
    ),
  )("gives $name to a living $familyId", ({ power, familyId }) => {
    const engine = setup({ map });
    const cell = plant(engine, familyId);
    const player = engine.state.players.get(BLUE_PLAYER)!;
    const before = player.stamina;

    const { rejections, events, touchedCells } = stepWithoutCycle(engine, [
      graft(power),
    ]);

    expect(rejections).toEqual([]);
    expect(events).toEqual([
      {
        playerId: BLUE_PLAYER,
        type: "cardPlayed",
        payload: { commandId: "c1", cardId: cardOf(power) },
      },
    ]);
    // La même plante, avec un pouvoir de plus : rien n'est né.
    expect(cellAt(engine.state.board, TARGET.x, TARGET.y)).toBe(cell);
    expect(engine.state.board.cells.size).toBe(1);
    expect(cell.behaviors).toEqual([
      {
        behaviorId: power.behavior.id,
        inheritanceRemaining: power.behavior.inheritableScore,
      },
    ]);
    expect(touchedCells.size).toBe(1);
    expect(player.stamina).toBe(before - CARD_COST.power);
    expect(player.hand).not.toContain(cardOf(power));
  });

  it("damages every neighbor from the next cycle once it gave poison", () => {
    const engine = setup({ map });
    plant(engine, "flora");
    spawnCells(engine, [{ x: TARGET.x + 1, y: TARGET.y }]);
    stepWithoutCycle(engine);
    stepWithoutCycle(engine, [graft(POISON_POWER)]);
    const before = lifeAt(engine, TARGET.x + 1, TARGET.y)!;

    stepOnce(engine);

    expect(lifeAt(engine, TARGET.x + 1, TARGET.y)).toBe(before - POISON_DAMAGE);
  });
});

describe("the target of a behavior card", () => {
  it.each([
    ["the plant of an enemy", RED],
    ["a plant far from any seed range", { x: 0, y: 6 }],
    ["a plant nobody owns", NOBODY],
  ])("can be %s", (_name, cell) => {
    const engine = setup();
    const { x, y } = plant(engine, "flora", cell);

    const { rejections } = stepWithoutCycle(engine, [
      graft(POISON_POWER, { x, y }),
    ]);

    expect(rejections).toEqual([]);
    expect(powersOn(engine, { x, y })).toEqual([POISON_POWER.behavior.id]);
  });

  it("keeps the powers it already had", () => {
    const engine = setup();
    plant(engine, "flora");

    stepWithoutCycle(engine, [graft(POISON_POWER)]);
    const { rejections } = stepWithoutCycle(engine, [graft(EXPLOSIVE_POWER)]);

    expect(rejections).toEqual([]);
    expect(powersOn(engine)).toEqual([
      POISON_POWER.behavior.id,
      EXPLOSIVE_POWER.behavior.id,
    ]);
  });

  it("is refused, and nothing changes, when it cannot take the power", () => {
    const engine = setup();
    expect(rejectionOf(engine, graft(POISON_POWER))).toBe("TARGET_NO_CELL");
    expect(rejectionOf(engine, graft(POISON_POWER, { x: 99, y: 0 }))).toBe(
      "CELL_OUT_OF_BOUNDS",
    );

    plant(engine, "tree");
    stepWithoutCycle(engine);
    expect(rejectionOf(engine, graft(POISON_POWER))).toBe(
      "TARGET_WRONG_FAMILY",
    );

    plant(engine, "flora", {
      x: 1,
      behaviors: [
        { behaviorId: POISON_POWER.behavior.id, inheritanceRemaining: 0 },
      ],
    });
    stepWithoutCycle(engine);
    expect(rejectionOf(engine, graft(POISON_POWER, { x: 1, y: 3 }))).toBe(
      "TARGET_HAS_POWER",
    );
  });

  it("is refused to a player who cannot pay the power", () => {
    const engine = setup();
    plant(engine, "flora");
    stepWithoutCycle(engine);
    const player = engine.state.players.get(BLUE_PLAYER)!;
    player.stamina = CARD_COST.power - 1;

    expect(rejectionOf(engine, graft(POISON_POWER))).toBe("NOT_ENOUGH_STAMINA");

    player.stamina = CARD_COST.power;
    expect(stepWithoutCycle(engine, [graft(POISON_POWER)]).rejections).toEqual(
      [],
    );
  });
});

describe("the birth effects of a power given to a living cell", () => {
  const BESIDE = { x: TARGET.x + 1, y: TARGET.y };

  /** Une plante déjà née, à côté d'une cellule qui reçoit ses effets. */
  function settled(familyId: string, options?: TestMatchOptions) {
    const engine = setup(options);
    plant(engine, familyId);
    const [neighbor] = spawnCells(engine, [BESIDE]);
    stepWithoutCycle(engine);
    return { engine, neighbor: neighbor! };
  }

  it("happen when the card is played, and only once", () => {
    const { engine, neighbor } = settled("mushroom");
    const before = neighbor.reproductionPoints;

    stepWithoutCycle(engine, [graft(VITALITY_POWER)]);

    const after = neighbor.reproductionPoints;
    expect(after).toBeGreaterThan(before);
    expect(engine.state.plants.grafts).toEqual([]);
    stepWithoutCycle(engine);
    stepWithoutCycle(engine);
    expect(neighbor.reproductionPoints).toBe(after);
  });

  it("do not repeat those of the powers it already had", () => {
    const { engine, neighbor } = settled("mushroom");
    stepWithoutCycle(engine, [graft(VITALITY_POWER)]);
    const after = neighbor.reproductionPoints;

    stepWithoutCycle(engine, [graft(SILENCER_POWER)]);

    expect(neighbor.reproductionPoints).toBe(after);
    const silence = () =>
      currentTileAttribute(engine.state, BESIDE.x, BESIDE.y, "silence");
    expect(silence()).toBeGreaterThan(0);
    // Il tombe avec la plante, comme celui d'un Silencer né ainsi.
    engine.state.plants.condemned.add(
      [...engine.state.board.cells].find(
        ([, { x, y }]) => x === TARGET.x && y === TARGET.y,
      )![0],
    );
    stepOnce(engine);
    expect(silence()).toBe(0);
  });

  it("guard the neighbors of a tree that becomes a guardian", () => {
    const { engine, neighbor } = settled("tree");

    stepWithoutCycle(engine, [graft(GUARDIAN_POWER)]);

    expect(currentAttribute(engine.state, neighbor, "guard")).toBeGreaterThan(
      0,
    );
  });

  it("happen once for a cell that receives the card the step it appears", () => {
    const engine = setup();
    plant(engine, "mushroom");
    const [neighbor] = spawnCells(engine, [BESIDE]);
    const reference = settled("mushroom");
    stepWithoutCycle(reference.engine, [graft(VITALITY_POWER)]);

    stepWithoutCycle(engine, [graft(VITALITY_POWER)]);

    expect(neighbor!.reproductionPoints).toBe(
      reference.neighbor.reproductionPoints,
    );
  });

  it("wait for the adult size of a cell that still grows", () => {
    const growth = 3;
    const { engine, neighbor } = settled("mushroom", {
      gameData: { growthCycles: { mushroom: growth } },
    });
    const before = neighbor.reproductionPoints;

    stepWithoutCycle(engine, [graft(VITALITY_POWER)]);
    for (let cycle = 1; cycle < growth; cycle += 1) stepOnce(engine);
    expect(neighbor.reproductionPoints).toBe(before);

    stepOnce(engine);
    const after = neighbor.reproductionPoints;
    expect(after).toBeGreaterThan(before);
    stepOnce(engine);
    expect(neighbor.reproductionPoints).toBe(after);
  });

  it("are lost with a cell that dies before its adult size", () => {
    const { engine, neighbor } = settled("mushroom", {
      gameData: { growthCycles: { mushroom: 2 } },
    });
    const before = neighbor.reproductionPoints;
    stepWithoutCycle(engine, [graft(VITALITY_POWER)]);
    removeCell(
      engine.state.board,
      cellAt(engine.state.board, TARGET.x, TARGET.y)!,
    );
    // Une autre plante a pris sa case : elle n'a pas reçu la carte.
    plant(engine, "mushroom");

    for (let cycle = 0; cycle < 4; cycle += 1) stepOnce(engine);

    expect(neighbor.reproductionPoints).toBe(before);
    expect(engine.state.plants.grafts).toEqual([]);
  });

  it("are forgotten when the map is cleared", () => {
    const { engine } = settled("mushroom", {
      gameData: { growthCycles: { mushroom: 5 } },
    });
    stepWithoutCycle(engine, [graft(VITALITY_POWER)]);
    expect(engine.state.plants.grafts).toHaveLength(1);

    stepWithoutCycle(engine, [
      { type: "clearMap", playerId: BLUE_PLAYER, commandId: "c2" },
    ]);

    expect(engine.state.plants.grafts).toEqual([]);
  });

  it("leave its death effects to its death", () => {
    const { engine, neighbor } = settled("flora");
    stepWithoutCycle(engine, [graft(EXPLOSIVE_POWER)]);
    const before = neighbor.life;

    const target = [...engine.state.board.cells].find(
      ([, { x, y }]) => x === TARGET.x && y === TARGET.y,
    )!;
    engine.state.plants.condemned.add(target[0]);
    stepOnce(engine);

    expect(cellAt(engine.state.board, TARGET.x, TARGET.y)).toBeUndefined();
    expect(neighbor.life).toBe(before - EXPLOSIVE_DAMAGE);
  });
});
