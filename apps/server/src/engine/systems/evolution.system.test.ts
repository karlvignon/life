import { describe, expect, it } from "vitest";
import { cellAt, indexOf } from "../board/board";
import {
  createTestEngine,
  livingPositions,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
} from "../Testing/fixtures";
import { evolutionSystem } from "./evolution.system";
import { lifecycleSystem } from "./lifecycle.system";

/** Trois cellules de Conway en ligne : un blinker, horizontal au départ. */
const blinker = [1, 2, 3].map((x) => ({
  x,
  y: 2,
  essenceId: "game-of-life",
}));

describe("evolutionSystem", () => {
  it("runs one evolution step per cycle however many frames are rendered", () => {
    const engine = createTestEngine();
    const blinkerOrigin = spawnCells(engine, blinker)[1]!.origin;

    stepOnce(engine);
    const afterStep = livingPositions(engine);
    expect(afterStep).toEqual(["2,1", "2,2", "2,3"]);
    // Les deux bouts sont nés de la règle ; le centre, lui, a survécu.
    const { board } = engine.state;
    expect(cellAt(board, 2, 1)!.origin).toBe("evolution");
    expect(cellAt(board, 2, 3)!.origin).toBe("evolution");
    expect(cellAt(board, 2, 2)!.origin).toBe(blinkerOrigin);

    // Sans nouveau cycle : aucune case ne change.
    for (let i = 0; i < 5; i++) {
      expect(stepWithoutCycle(engine).touchedCells.size).toBe(0);
    }
    expect(livingPositions(engine)).toEqual(afterStep);

    stepOnce(engine);
    expect(livingPositions(engine)).toEqual(["1,2", "2,2", "3,2"]);
  });

  it("declares and executes Evolution -> Growth -> Competition -> Inheritance -> Merge -> Weather -> Lifecycle", () => {
    // L'ordre est celui de `GameEngine.step` : il ne se déclare plus.
    const engine = createTestEngine({ size: 5 });
    const { board } = engine.state;
    spawnCells(engine, blinker);

    stepOnce(engine);

    expect(cellAt(board, 2, 1)).toBeDefined();
    expect(cellAt(board, 2, 2)).toBeDefined();
    expect(cellAt(board, 2, 3)).toBeDefined();
    expect(cellAt(board, 1, 2)).toBeUndefined();
    expect(cellAt(board, 3, 2)).toBeUndefined();
  });

  it("condemns the cells that do not survive and leaves their death to the lifecycle", () => {
    const engine = createTestEngine({ size: 5 });
    const { state } = engine;
    const { board, plants } = state;
    spawnCells(engine, blinker);
    state.clock.cycle = 1;
    state.clock.cycleOpened = true;

    // L'évolution seule : les nouveau-nés sont là, les condamnées aussi.
    evolutionSystem(state);
    expect(livingPositions(engine)).toEqual([
      "2,1",
      "1,2",
      "2,2",
      "3,2",
      "2,3",
    ]);
    expect([...plants.condemned]).toEqual([
      indexOf(board, 1, 2),
      indexOf(board, 3, 2),
    ]);
    expect(cellAt(board, 2, 1)!.newborn).toBe(true);
    expect(cellAt(board, 2, 3)!.newborn).toBe(true);

    // La règle de mort du même pas les retire.
    lifecycleSystem(state);
    expect(plants.condemned.size).toBe(0);
    expect(livingPositions(engine)).toEqual(["2,1", "2,2", "2,3"]);
  });

  it("does nothing on a step that opens no cycle", () => {
    const engine = createTestEngine({ size: 5 });
    const { state } = engine;
    spawnCells(engine, blinker);
    state.clock.cycle = 1;
    state.clock.cycleOpened = false;

    evolutionSystem(state);

    expect(livingPositions(engine)).toEqual(["1,2", "2,2", "3,2"]);
    expect(state.plants.condemned.size).toBe(0);
  });
});
