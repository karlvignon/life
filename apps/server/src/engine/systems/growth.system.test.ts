import { describe, expect, it } from "vitest";
import type { CellBehaviorDefinition } from "@/shared/content/behaviors";
import { NO_GROWTH_CYCLES } from "@/shared/content/growth";
import {
  createTestEngineWith,
  lifeAt,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
} from "../Testing/fixtures";
import { growthSystem } from "./growth.system";

/** Vie des cellules que pose `spawnCells`. */
const FULL_LIFE = 100;
/** Part de vie maximale que retire le modificateur inné du test. */
const FRAILTY = 0.5;

const frail: CellBehaviorDefinition = {
  id: "test-frail",
  kind: "cell.modifiers",
  inheritableScore: 0,
  modifiers: [
    { attribute: "maximumLife", operation: "percent", value: -FRAILTY },
  ],
};
const carrying = [{ behaviorId: frail.id, inheritanceRemaining: 0 }];

describe("growthSystem", () => {
  it("settles life when the innate modifiers of a cell start acting", () => {
    // Sans durée de pousse : adulte à la naissance.
    const adult = createTestEngineWith([frail]);
    spawnCells(adult, [{ x: 2, y: 2, behaviors: carrying }]);
    stepWithoutCycle(adult);
    expect(lifeAt(adult, 2, 2)).toBe(FULL_LIFE * (1 - FRAILTY));

    // En pousse : ses modificateurs innés attendent sa taille adulte.
    const growthCycles = 2;
    const growing = createTestEngineWith([frail], {
      gameData: {
        growthCycles: { ...NO_GROWTH_CYCLES, static: growthCycles },
      },
    });
    spawnCells(growing, [{ x: 2, y: 2, behaviors: carrying }]);
    for (let cycle = 1; cycle < growthCycles; cycle++) {
      stepOnce(growing);
      expect(lifeAt(growing, 2, 2)).toBe(FULL_LIFE);
    }
    stepOnce(growing);
    expect(growing.state.clock.cycle).toBe(growthCycles);
    expect(lifeAt(growing, 2, 2)).toBe(FULL_LIFE * (1 - FRAILTY));
  });

  it("settles a cell on the very cycle it becomes adult, and only then", () => {
    const growthCycles = 2;
    const engine = createTestEngineWith([frail], {
      gameData: {
        growthCycles: { ...NO_GROWTH_CYCLES, static: growthCycles },
      },
    });
    const { state } = engine;
    spawnCells(engine, [{ x: 2, y: 2, behaviors: carrying }]);
    state.clock.cycleOpened = true;

    state.clock.cycle = growthCycles - 1;
    growthSystem(state);
    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE);

    // Adulte, mais le pas n'ouvre aucun cycle : rien ne bouge.
    state.clock.cycle = growthCycles;
    state.clock.cycleOpened = false;
    growthSystem(state);
    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE);

    state.clock.cycleOpened = true;
    growthSystem(state);
    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE * (1 - FRAILTY));
  });
});
