import { describe, expect, it, vi } from "vitest";
import { SACRED_TREE_CAPTURE_CYCLES } from "@/shared/content/fixtures";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "@/shared/content/roster";
import { cellAt } from "../board/board";
import type { GameEngine } from "../engine";
import {
  BLUE_PLAYER,
  createTestEngine,
  RED_PLAYER,
  stepOnce,
  stepWithoutCycle,
  surround,
} from "../Testing/fixtures";
import type { Command } from "../types";

// Un test de règles : ses propres cartes et son propre barème.
vi.mock(
  "@/shared/content/cards/CardCostTable",
  () => import("@/shared/content/Testing/ruleCardCosts"),
);
vi.mock("@/shared/content/cards/Card.catalog", async (original) =>
  (await import("@/shared/content/Testing/ruleCards")).withRuleCards(
    await original(),
  ),
);

const TREES = [
  { x: 1, y: 1 },
  { x: 5, y: 1 },
  { x: 9, y: 1 },
];
/** Un second joueur de l'équipe bleue. */
const BLUE_ALLY = "p3";
const RED = { playerId: RED_PLAYER, teamId: RED_TEAM_ID };
const ALLY = { playerId: BLUE_ALLY, teamId: BLUE_TEAM_ID };

function setup(sacredTrees?: number) {
  const engine = createTestEngine({
    size: 11,
    ...(sacredTrees !== undefined && { victory: { sacredTrees } }),
  });
  engine.addPlayer(BLUE_ALLY, { teamId: BLUE_TEAM_ID });
  engine.placeFixtures({ spawns: [], sacredTrees: TREES });
  return { engine, objectives: engine.state.objectives };
}

/** Laisse aux encerclements en place le temps de devenir des captures. */
function capture(engine: GameEngine): void {
  for (let cycle = 0; cycle < SACRED_TREE_CAPTURE_CYCLES; cycle++) {
    stepOnce(engine);
  }
}

const play: Command = {
  type: "playCard",
  playerId: BLUE_PLAYER,
  commandId: "late",
  cardId: "mushroom:mushroom-birth",
  x: 5,
  y: 6,
  rotation: 0,
};

describe("victorySystem", () => {
  it("has no winner while no team holds enough sacred trees", () => {
    const { engine, objectives } = setup(2);
    surround(engine, TREES[0]!.x, TREES[0]!.y);
    surround(engine, TREES[1]!.x, TREES[1]!.y, RED);

    capture(engine);

    expect(cellAt(engine.state.board, 1, 1)!.playerId).toBe(BLUE_PLAYER);
    expect(cellAt(engine.state.board, 5, 1)!.playerId).toBe(RED_PLAYER);
    expect(objectives.winnerTeamId).toBeNull();
  });

  it("makes the team that holds enough of them the winner", () => {
    const { engine, objectives } = setup(2);
    surround(engine, TREES[0]!.x, TREES[0]!.y, RED);
    capture(engine);
    expect(objectives.winnerTeamId).toBeNull();

    surround(engine, TREES[2]!.x, TREES[2]!.y, RED);
    capture(engine);

    expect(objectives.winnerTeamId).toBe(RED_TEAM_ID);
  });

  it("counts the trees of a team, whichever of its players holds them", () => {
    const { engine, objectives } = setup(2);
    surround(engine, TREES[0]!.x, TREES[0]!.y);
    surround(engine, TREES[2]!.x, TREES[2]!.y, ALLY);

    capture(engine);

    expect(cellAt(engine.state.board, 1, 1)!.playerId).toBe(BLUE_PLAYER);
    expect(cellAt(engine.state.board, 9, 1)!.playerId).toBe(BLUE_ALLY);
    expect(objectives.winnerTeamId).toBe(BLUE_TEAM_ID);
  });

  it("no longer counts a tree the team has lost", () => {
    const { engine, objectives } = setup(2);
    const first = surround(engine, TREES[0]!.x, TREES[0]!.y);
    capture(engine);
    // Les rouges reprennent le premier arbre pendant que les bleus prennent
    // le second : chaque équipe en tient un.
    for (const cell of first) Object.assign(cell, RED);
    surround(engine, TREES[1]!.x, TREES[1]!.y);

    capture(engine);

    expect(cellAt(engine.state.board, 1, 1)!.playerId).toBe(RED_PLAYER);
    expect(cellAt(engine.state.board, 5, 1)!.playerId).toBe(BLUE_PLAYER);
    expect(objectives.winnerTeamId).toBeNull();
  });

  it("settles two teams that get there on the same cycle by their order", () => {
    const { engine, objectives } = setup(1);
    surround(engine, TREES[0]!.x, TREES[0]!.y, RED);
    surround(engine, TREES[2]!.x, TREES[2]!.y);

    capture(engine);

    expect(engine.state.rules.teams[0]!.id).toBe(BLUE_TEAM_ID);
    expect(objectives.winnerTeamId).toBe(BLUE_TEAM_ID);
  });

  it.each([undefined, 0])(
    "never ends a match whose rules ask for %s sacred trees",
    (sacredTrees) => {
      const { engine, objectives } = setup(sacredTrees);
      for (const { x, y } of TREES) surround(engine, x, y);

      capture(engine);

      expect(engine.state.rules.victory).toBeNull();
      expect(objectives.winnerTeamId).toBeNull();
    },
  );

  it("refuses a number of sacred trees that is not one", () => {
    expect(() => createTestEngine({ victory: { sacredTrees: -1 } })).toThrow(
      RangeError,
    );
    expect(() => createTestEngine({ victory: { sacredTrees: 1.5 } })).toThrow(
      RangeError,
    );
  });
});

describe("a match that is won", () => {
  function won() {
    const { engine, objectives } = setup(1);
    surround(engine, TREES[0]!.x, TREES[0]!.y);
    capture(engine);
    expect(objectives.winnerTeamId).toBe(BLUE_TEAM_ID);
    return engine;
  }

  it("stands still: time no longer passes, only the steps are counted", () => {
    const engine = won();
    const before = structuredClone(engine.state);

    const result = stepOnce(engine);
    stepOnce(engine);

    expect(result).toEqual({
      rejections: [],
      events: [],
      touchedCells: new Set(),
      touchedModifiers: new Set(),
      touchedSpores: new Set(),
      touchedPickups: new Set(),
    });
    expect({ ...engine.state, tick: before.tick }).toEqual(before);
    expect(engine.state.tick).toBe(before.tick + 2);
  });

  it("refuses every command, whoever sends it", () => {
    const engine = won();
    const before = structuredClone(engine.state);
    const commands: Command[] = [
      play,
      { type: "clearMap", playerId: RED_PLAYER, commandId: "clear" },
    ];

    const { rejections, events } = stepWithoutCycle(engine, commands);

    expect(rejections).toEqual(
      commands.map(({ playerId, commandId }) => ({
        playerId,
        commandId,
        code: "MATCH_ENDED",
      })),
    );
    expect(events).toEqual([]);
    expect({ ...engine.state, tick: before.tick }).toEqual(before);
  });

  it("still tells the clients what its last cycle changed", () => {
    const { engine } = setup(1);
    surround(engine, TREES[0]!.x, TREES[0]!.y);
    for (let cycle = 1; cycle < SACRED_TREE_CAPTURE_CYCLES; cycle++) {
      stepOnce(engine);
    }

    // Le pas de la capture est aussi celui de la victoire.
    const last = stepOnce(engine);

    expect(engine.state.objectives.winnerTeamId).toBe(BLUE_TEAM_ID);
    expect(last.touchedCells.size).toBe(1);
  });
});
