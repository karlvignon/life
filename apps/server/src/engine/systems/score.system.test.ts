import { describe, expect, it } from "vitest";
import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import {
  NO_INHERITANCE,
  type ScoreBehaviorDefinition,
} from "@/shared/content/behaviors";
import {
  SACRED_TREE_CAPTURE_CYCLES,
  SACRED_TREE_POINTS,
} from "@/shared/content/fixtures";
import { NEUTRAL_PLAYER_ID } from "@/shared/content/players";
import { RED_TEAM_ID } from "@/shared/content/roster";
import { NEUTRAL_TEAM_ID } from "@/shared/content/teams";
import { removeCell } from "../board/board";
import { pointsOf } from "../objectives/objectives";
import {
  BLUE_PLAYER,
  createTestEngine,
  createTestEngineWith,
  RED_PLAYER,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
  surround,
} from "../Testing/fixtures";

const score = (id: string, points: number): ScoreBehaviorDefinition => ({
  id,
  kind: "cell.score",
  inheritableScore: NO_INHERITANCE,
  points,
});
const TWO = score("test-two-points", 2);
const FIVE = score("test-five-points", 5);
const NOTHING = score("test-no-point", 0);
const carrying = (...definitions: ScoreBehaviorDefinition[]) => ({
  behaviors: definitions.map(toBehaviorInstance),
});

describe("scoreSystem", () => {
  it("gives each player what the cells they own are worth", () => {
    const engine = createTestEngineWith([TWO, FIVE, NOTHING]);
    const { objectives } = engine.state;
    spawnCells(engine, [
      { x: 1, y: 1, ...carrying(TWO) },
      { x: 2, y: 1, ...carrying(TWO, FIVE) },
      { x: 3, y: 1, ...carrying(NOTHING) },
      { x: 4, y: 1 },
      {
        x: 1,
        y: 3,
        playerId: RED_PLAYER,
        teamId: RED_TEAM_ID,
        ...carrying(FIVE),
      },
    ]);

    stepWithoutCycle(engine);

    expect(pointsOf(objectives, BLUE_PLAYER)).toBe(
      2 * TWO.points + FIVE.points,
    );
    expect(pointsOf(objectives, RED_PLAYER)).toBe(FIVE.points);
    expect([...objectives.points.keys()].sort()).toEqual(
      [BLUE_PLAYER, RED_PLAYER].sort(),
    );
  });

  it("follows the cells: one that leaves or changes hands takes its points along", () => {
    const engine = createTestEngineWith([TWO, FIVE]);
    const { objectives, board } = engine.state;
    const [kept, lost, taken] = spawnCells(engine, [
      { x: 1, y: 1, ...carrying(TWO) },
      { x: 2, y: 1, ...carrying(FIVE) },
      { x: 3, y: 1, ...carrying(TWO) },
    ]);
    stepWithoutCycle(engine);
    expect(pointsOf(objectives, BLUE_PLAYER)).toBe(
      2 * TWO.points + FIVE.points,
    );

    removeCell(board, lost!);
    taken!.playerId = RED_PLAYER;
    taken!.teamId = RED_TEAM_ID;
    stepWithoutCycle(engine);

    expect(kept!.playerId).toBe(BLUE_PLAYER);
    expect(pointsOf(objectives, BLUE_PLAYER)).toBe(TWO.points);
    expect(pointsOf(objectives, RED_PLAYER)).toBe(TWO.points);
  });

  it("counts nothing for a cell that belongs to nobody", () => {
    const engine = createTestEngineWith([FIVE]);
    spawnCells(engine, [
      {
        x: 1,
        y: 1,
        playerId: NEUTRAL_PLAYER_ID,
        teamId: NEUTRAL_TEAM_ID,
        ...carrying(FIVE),
      },
    ]);

    stepWithoutCycle(engine);

    expect(engine.state.objectives.points.size).toBe(0);
  });

  it("scores a sacred tree for whoever holds it, and only once captured", () => {
    const engine = createTestEngine({ size: 9 });
    const { objectives } = engine.state;
    engine.placeFixtures({ spawns: [], sacredTrees: [{ x: 4, y: 4 }] });
    const neighbors = surround(engine, 4, 4);

    for (let cycle = 1; cycle < SACRED_TREE_CAPTURE_CYCLES; cycle++) {
      stepOnce(engine);
    }
    expect(pointsOf(objectives, BLUE_PLAYER)).toBe(0);
    stepOnce(engine);
    expect(pointsOf(objectives, BLUE_PLAYER)).toBe(SACRED_TREE_POINTS);

    // Repris : le point change de joueur avec l'arbre.
    for (const cell of neighbors) {
      cell.playerId = RED_PLAYER;
      cell.teamId = RED_TEAM_ID;
    }
    for (let cycle = 0; cycle < SACRED_TREE_CAPTURE_CYCLES; cycle++) {
      stepOnce(engine);
    }
    expect(pointsOf(objectives, BLUE_PLAYER)).toBe(0);
    expect(pointsOf(objectives, RED_PLAYER)).toBe(SACRED_TREE_POINTS);
  });

  it("forgets the points of a map that was cleared", () => {
    const engine = createTestEngineWith([FIVE]);
    spawnCells(engine, [{ x: 1, y: 1, ...carrying(FIVE) }]);
    stepWithoutCycle(engine);

    stepWithoutCycle(engine, [
      { type: "clearMap", playerId: BLUE_PLAYER, commandId: "clear" },
    ]);

    expect(pointsOf(engine.state.objectives, BLUE_PLAYER)).toBe(0);
  });
});
