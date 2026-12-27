import { describe, expect, it } from "vitest";
import {
  BLIND_SEEDING_BEHAVIOR_ID,
  type BehaviorInstance,
} from "@/shared/content/behaviors";
import { seedRangeBehavior } from "@/shared/content/cards/SeedRange";
import { DEFAULT_FAMILY_GROWTH_CYCLES } from "@/shared/content/growth";
import { RED_TEAM_ID, BLUE_TEAM_ID } from "@/shared/content/roster";
import {
  createTestEngineWith,
  RED_PLAYER,
  spawnCells,
  stepOnce,
} from "../Testing/fixtures";
import { hasBlindSeeding, seedCoverage } from "./seeding";

const SIZE = 7;

function range(value: number): BehaviorInstance {
  return {
    behaviorId: seedRangeBehavior(value).id,
    inheritanceRemaining: -1,
  };
}

function covered(cells: Set<number>): string[] {
  return [...cells]
    .sort((left, right) => left - right)
    .map((index) => `${index % SIZE},${Math.floor(index / SIZE)}`);
}

const RANGES = [0, 1, 2].map(seedRangeBehavior);

describe("seedCoverage", () => {
  it("covers a square around each seeding cell of the team, clamped to the grid", () => {
    const engine = createTestEngineWith(RANGES);
    spawnCells(engine, [{ x: 0, y: 0, behaviors: [range(1)] }]);

    expect(covered(seedCoverage(engine.state, BLUE_TEAM_ID))).toEqual([
      "0,0",
      "1,0",
      "0,1",
      "1,1",
    ]);
  });

  it("covers its own cell and its neighbours with a range of one", () => {
    const engine = createTestEngineWith(RANGES);
    spawnCells(engine, [{ x: 3, y: 3, behaviors: [range(1)] }]);

    expect(seedCoverage(engine.state, BLUE_TEAM_ID).size).toBe(9);
  });

  it("covers a hexagon around a seeding cell on a map of hexagonal cells", () => {
    const engine = createTestEngineWith(RANGES, { map: { gridKind: "hex" } });
    spawnCells(engine, [{ x: 3, y: 3, behaviors: [range(1)] }]);

    expect(covered(seedCoverage(engine.state, BLUE_TEAM_ID))).toEqual([
      "3,2",
      "4,2",
      "2,3",
      "3,3",
      "4,3",
      "3,4",
      "4,4",
    ]);

    spawnCells(engine, [{ x: 0, y: 0, behaviors: [range(2)] }]);
    expect(covered(seedCoverage(engine.state, BLUE_TEAM_ID))).toEqual([
      "0,0",
      "1,0",
      "2,0",
      "0,1",
      "1,1",
      "0,2",
      "1,2",
      "3,2",
      "4,2",
      "2,3",
      "3,3",
      "4,3",
      "3,4",
      "4,4",
    ]);
  });

  it("ignores other teams, cells without range and unknown behaviors", () => {
    const engine = createTestEngineWith(RANGES);
    spawnCells(engine, [
      {
        x: 1,
        y: 1,
        behaviors: [range(2)],
        playerId: RED_PLAYER,
        teamId: RED_TEAM_ID,
      },
      { x: 3, y: 3 },
      {
        x: 5,
        y: 5,
        behaviors: [{ behaviorId: "missing", inheritanceRemaining: 0 }],
      },
    ]);

    expect(seedCoverage(engine.state, BLUE_TEAM_ID).size).toBe(0);
    expect(seedCoverage(engine.state, RED_TEAM_ID).size).toBeGreaterThan(0);
  });

  it("adds up the seed ranges a cell carries", () => {
    const engine = createTestEngineWith(RANGES);
    spawnCells(engine, [{ x: 3, y: 3, behaviors: [range(1), range(2)] }]);

    // Rayon 3 autour du centre d'une carte de 7 : toute la carte.
    expect(seedCoverage(engine.state, BLUE_TEAM_ID).size).toBe(SIZE * SIZE);
  });

  it("does not seed with a zero range, whatever declares it", () => {
    const engine = createTestEngineWith(RANGES);
    spawnCells(engine, [{ x: 3, y: 3, behaviors: [range(0)] }]);

    expect(seedCoverage(engine.state, BLUE_TEAM_ID).size).toBe(0);
  });

  it("opens no range while the cell is still growing", () => {
    const growthCycles = { mushroom: DEFAULT_FAMILY_GROWTH_CYCLES.mushroom };
    const engine = createTestEngineWith(RANGES, { gameData: { growthCycles } });
    spawnCells(engine, [
      { x: 3, y: 3, essenceId: "mushroom", behaviors: [range(1)] },
    ]);

    for (let cycle = 1; cycle < growthCycles.mushroom; cycle++) {
      stepOnce(engine);
      expect(seedCoverage(engine.state, BLUE_TEAM_ID).size).toBe(0);
    }
    stepOnce(engine);
    expect(seedCoverage(engine.state, BLUE_TEAM_ID).size).toBe(9);
  });
});

describe("hasBlindSeeding", () => {
  it("is carried by the behaviors of the card, by id", () => {
    expect(hasBlindSeeding([range(1)])).toBe(false);
    expect(
      hasBlindSeeding([
        range(1),
        { behaviorId: BLIND_SEEDING_BEHAVIOR_ID, inheritanceRemaining: 0 },
      ]),
    ).toBe(true);
  });
});
