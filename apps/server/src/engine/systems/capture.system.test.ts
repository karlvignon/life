import { describe, expect, it } from "vitest";
import {
  SACRED_TREE_CAPTURE_BEHAVIOR,
  SACRED_TREE_CAPTURE_CYCLES,
  SACRED_TREE_GRANTED_BEHAVIORS,
  SACRED_TREE_SEED_RANGE,
} from "@/shared/content/fixtures";
import { NEUTRAL_PLAYER_ID } from "@/shared/content/players";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "@/shared/content/roster";
import { NEUTRAL_TEAM_ID } from "@/shared/content/teams";
import { currentAttribute } from "../attributes/current";
import { cellAt, indexOf, removeCell, type CellState } from "../board/board";
import { seedCoverage } from "../cards/seeding";
import type { GameEngine } from "../engine";
import {
  BLUE_PLAYER,
  createTestEngine,
  RED_PLAYER,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
  surround,
} from "../Testing/fixtures";

const TREE = { x: 4, y: 4 };
const CYCLES = SACRED_TREE_CAPTURE_CYCLES;
const GRANTED = SACRED_TREE_GRANTED_BEHAVIORS.map(({ id }) => id);

function setup() {
  const engine = createTestEngine({ size: 9 });
  engine.placeFixtures({ spawns: [], sacredTrees: [TREE] });
  return { engine, tree: cellAt(engine.state.board, TREE.x, TREE.y)! };
}

/** Avance de ce nombre de cycles. */
function cycles(engine: GameEngine, count: number): void {
  for (let cycle = 0; cycle < count; cycle++) stepOnce(engine);
}

/** Où en est la capture de la cellule ; undefined si personne ne l'encercle. */
const progressOf = (cell: CellState) =>
  cell.behaviors.find(
    ({ behaviorId }) => behaviorId === SACRED_TREE_CAPTURE_BEHAVIOR.id,
  )!.state;

const carried = (cell: CellState) =>
  cell.behaviors.map(({ behaviorId }) => behaviorId);

/** Passe ces cellules à l'équipe rouge. */
function handToRed(cells: ReadonlyArray<CellState>): void {
  for (const cell of cells) {
    cell.playerId = RED_PLAYER;
    cell.teamId = RED_TEAM_ID;
  }
}

describe("captureSystem", () => {
  it("counts the cycles a player keeps a sacred tree surrounded", () => {
    const { engine, tree } = setup();
    surround(engine, TREE.x, TREE.y);

    cycles(engine, CYCLES - 1);

    expect(progressOf(tree)).toEqual({
      kind: "capture-progress",
      playerId: BLUE_PLAYER,
      cycles: CYCLES - 1,
    });
    expect(tree).toMatchObject({
      playerId: NEUTRAL_PLAYER_ID,
      teamId: NEUTRAL_TEAM_ID,
    });
    expect(carried(tree)).toEqual([SACRED_TREE_CAPTURE_BEHAVIOR.id]);
  });

  it("gives the tree to the player who kept it surrounded long enough", () => {
    const { engine, tree } = setup();
    const { lifeId, life } = tree;
    surround(engine, TREE.x, TREE.y);

    cycles(engine, CYCLES);

    expect(tree).toMatchObject({ playerId: BLUE_PLAYER, teamId: BLUE_TEAM_ID });
    expect(progressOf(tree)).toBeUndefined();
    // La même cellule : elle a changé de main, pas de vie.
    expect(cellAt(engine.state.board, TREE.x, TREE.y)).toBe(tree);
    expect(tree).toMatchObject({ lifeId, life });
  });

  it("turns on what the capture grants: a wider seed range, for the captor's team", () => {
    const { engine, tree } = setup();
    const { state } = engine;
    const far = indexOf(state.board, TREE.x + SACRED_TREE_SEED_RANGE, TREE.y);
    surround(engine, TREE.x, TREE.y);
    expect(currentAttribute(state, tree, "seedRange")).toBe(0);
    expect(seedCoverage(state, BLUE_TEAM_ID).has(far)).toBe(false);

    cycles(engine, CYCLES);

    expect(carried(tree)).toEqual([
      SACRED_TREE_CAPTURE_BEHAVIOR.id,
      ...GRANTED,
    ]);
    expect(currentAttribute(state, tree, "seedRange")).toBe(
      SACRED_TREE_SEED_RANGE,
    );
    // Sur cette carte, la portée de l'arbre couvre tout.
    expect(seedCoverage(state, BLUE_TEAM_ID).size).toBe(
      state.board.width * state.board.height,
    );
    expect(seedCoverage(state, RED_TEAM_ID).size).toBe(0);
  });

  it("tells the clients about each cycle of a capture, and about nothing else", () => {
    const { engine } = setup();
    const { board } = engine.state;
    const treeIndex = indexOf(board, TREE.x, TREE.y);
    stepOnce(engine);
    // Personne autour : rien ne change, rien n'est signalé.
    expect(stepOnce(engine).touchedCells.size).toBe(0);

    surround(engine, TREE.x, TREE.y);
    stepWithoutCycle(engine);

    expect([...stepOnce(engine).touchedCells]).toEqual([treeIndex]);
    // Un pas sans cycle ne fait avancer aucune capture.
    expect(stepWithoutCycle(engine).touchedCells.size).toBe(0);
    expect([...stepOnce(engine).touchedCells]).toEqual([treeIndex]);
  });

  it("starts over when the circle breaks, even for one cycle", () => {
    const { engine, tree } = setup();
    const neighbors = surround(engine, TREE.x, TREE.y);
    cycles(engine, CYCLES - 1);

    removeCell(engine.state.board, neighbors[0]!);
    stepOnce(engine);
    expect(progressOf(tree)).toBeUndefined();

    surround(engine, TREE.x, TREE.y);
    cycles(engine, CYCLES - 1);
    expect(tree.playerId).toBe(NEUTRAL_PLAYER_ID);
    expect(progressOf(tree)).toMatchObject({ cycles: CYCLES - 1 });

    stepOnce(engine);
    expect(tree.playerId).toBe(BLUE_PLAYER);
  });

  it("captures nothing while two players share the circle", () => {
    const { engine, tree } = setup();
    const neighbors = surround(engine, TREE.x, TREE.y);
    handToRed(neighbors.slice(0, 1));

    cycles(engine, 2 * CYCLES);

    expect(tree.playerId).toBe(NEUTRAL_PLAYER_ID);
    expect(progressOf(tree)).toBeUndefined();
  });

  it("starts over for a player who takes the circle from another", () => {
    const { engine, tree } = setup();
    const neighbors = surround(engine, TREE.x, TREE.y);
    cycles(engine, CYCLES - 1);

    handToRed(neighbors);
    stepOnce(engine);

    expect(tree.playerId).toBe(NEUTRAL_PLAYER_ID);
    expect(progressOf(tree)).toEqual({
      kind: "capture-progress",
      playerId: RED_PLAYER,
      cycles: 1,
    });
  });

  it("lets another player take a captured tree the same way", () => {
    const { engine, tree } = setup();
    const { state } = engine;
    const neighbors = surround(engine, TREE.x, TREE.y);
    cycles(engine, CYCLES);
    expect(tree.playerId).toBe(BLUE_PLAYER);

    handToRed(neighbors);
    cycles(engine, CYCLES - 1);
    // Tant que la reprise n'est pas faite, l'arbre sert encore son joueur.
    expect(tree).toMatchObject({ playerId: BLUE_PLAYER, teamId: BLUE_TEAM_ID });
    expect(progressOf(tree)).toMatchObject({ playerId: RED_PLAYER });

    stepOnce(engine);

    expect(tree).toMatchObject({ playerId: RED_PLAYER, teamId: RED_TEAM_ID });
    expect(progressOf(tree)).toBeUndefined();
    // Ce que la capture active n'est porté qu'une fois, pour le nouveau joueur.
    expect(carried(tree)).toEqual([
      SACRED_TREE_CAPTURE_BEHAVIOR.id,
      ...GRANTED,
    ]);
    expect(currentAttribute(state, tree, "seedRange")).toBe(
      SACRED_TREE_SEED_RANGE,
    );
    // L'arbre n'ouvre plus rien aux bleus : il leur reste leurs cellules.
    const far = indexOf(state.board, 0, 0);
    expect(seedCoverage(state, RED_TEAM_ID).has(far)).toBe(true);
    expect(seedCoverage(state, BLUE_TEAM_ID).has(far)).toBe(false);
  });

  it("has nothing to capture for the player who already holds the tree", () => {
    const { engine, tree } = setup();
    surround(engine, TREE.x, TREE.y);
    cycles(engine, CYCLES);
    const behaviors = tree.behaviors;

    cycles(engine, CYCLES);

    expect(tree.playerId).toBe(BLUE_PLAYER);
    expect(tree.behaviors).toBe(behaviors);
  });

  it("captures each tree on its own", () => {
    const engine = createTestEngine({ size: 9 });
    engine.placeFixtures({
      spawns: [],
      sacredTrees: [
        { x: 1, y: 1 },
        { x: 6, y: 6 },
      ],
    });
    const { board } = engine.state;
    surround(engine, 1, 1);
    handToRed(surround(engine, 6, 6));

    cycles(engine, CYCLES);

    expect(cellAt(board, 1, 1)!.playerId).toBe(BLUE_PLAYER);
    expect(cellAt(board, 6, 6)!.playerId).toBe(RED_PLAYER);
  });

  it("leaves alone a cell that is not capturable, however surrounded", () => {
    const engine = createTestEngine({ size: 9 });
    const [plain] = spawnCells(engine, [
      { ...TREE, playerId: RED_PLAYER, teamId: RED_TEAM_ID },
    ]);
    surround(engine, TREE.x, TREE.y);

    cycles(engine, 2 * CYCLES);

    expect(plain).toMatchObject({ playerId: RED_PLAYER, behaviors: [] });
  });
});
