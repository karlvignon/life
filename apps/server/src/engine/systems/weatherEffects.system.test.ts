import { describe, expect, it } from "vitest";
import type {
  DegreeDamageBehaviorDefinition,
  LifecycleEffectsDefinition,
} from "@/shared/content/behaviors";
import { GUARDIAN_POWER } from "@/shared/content/cards/CardPower";
import {
  BUILTIN_BEHAVIOR_DEFINITIONS,
  FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID,
} from "@/shared/content/catalogs/builtinBehaviors";
import { modifiersAt } from "../attributes/modifiers";
import { indexOf } from "../board/board";
import type { GameEngine } from "../engine";
import {
  createTestEngine,
  createTestEngineWith,
  lifeAt,
  livingPositions,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { StepResult } from "../types";
import { weatherEffectsSystem } from "./weatherEffects.system";

/** Règles intégrées dont les tests dérivent leurs valeurs attendues. */
const COLD = BUILTIN_BEHAVIOR_DEFINITIONS.find(
  ({ id }) => id === "mushroom-cold-damage",
) as DegreeDamageBehaviorDefinition;
const TREE_AURA = (
  BUILTIN_BEHAVIOR_DEFINITIONS.find(
    ({ id }) => id === "tree-temperature-aura",
  ) as LifecycleEffectsDefinition
).onBirth!.find((effect) => effect.type === "modifier:add")!;

/** Vie des cellules que pose `spawnCells`. */
const FULL_LIFE = 100;
/** Température sous le seuil de froid du champignon. */
const FREEZING = COLD.thresholdDegrees - 1;

/** Impose la température : la météo saisonnière est masquée dès le pas suivant. */
function forceDegrees(engine: GameEngine, degrees: number): void {
  engine.state.weather.override = { enabled: true, degrees, windStrength: 0 };
}

/** Ouvre directement ce cycle, sans jouer ceux qui le précèdent. */
function openCycle(engine: GameEngine, cycle: number): StepResult {
  engine.state.clock.cycle = cycle - 1;
  return stepOnce(engine);
}

describe("weatherEffectsSystem", () => {
  it("leaves a cell the evolution has already condemned alone", () => {
    const engine = createTestEngine();
    forceDegrees(engine, FREEZING);
    spawnCells(engine, [
      { x: 2, y: 2, essenceId: "mushroom" },
      { x: 4, y: 4, essenceId: "mushroom" },
    ]);
    stepWithoutCycle(engine);
    const { state } = engine;
    state.clock.cycle = COLD.every;
    state.clock.cycleOpened = true;
    state.plants.condemned.add(indexOf(state.board, 2, 2));

    weatherEffectsSystem(state);

    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE);
    expect(lifeAt(engine, 4, 4)).toBeLessThan(FULL_LIFE);
  });

  it("applies weather damage once per cycle and never before the first cycle", () => {
    const engine = createTestEngine();
    forceDegrees(engine, FREEZING);
    spawnCells(engine, [{ x: 2, y: 2, essenceId: "mushroom" }]);

    for (let i = 0; i < 3; i++) stepWithoutCycle(engine);
    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE);

    openCycle(engine, COLD.every);
    for (let i = 0; i < 2; i++) stepWithoutCycle(engine);
    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE - COLD.lifeLoss);
  });

  it("never diverts weather damage to a guardian", () => {
    const engine = createTestEngine();
    forceDegrees(engine, FREEZING);
    spawnCells(engine, [
      { x: 2, y: 2, essenceId: "mushroom" },
      {
        x: 3,
        y: 3,
        behaviors: [
          { behaviorId: GUARDIAN_POWER.behavior.id, inheritanceRemaining: 0 },
        ],
      },
    ]);
    stepWithoutCycle(engine);
    expect(
      modifiersAt(engine.state.attributes, 2, 2).map(
        ({ attribute }) => attribute,
      ),
    ).toEqual(["guard"]);

    openCycle(engine, COLD.every);

    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE - COLD.lifeLoss);
    expect(lifeAt(engine, 3, 3)).toBe(FULL_LIFE);
  });

  it("applies deterministic weather rules through component deltas", () => {
    // Le système seul, sur un pas qui ouvre un cycle de dégâts.
    const engine = createTestEngine({ size: 5 });
    const { state } = engine;
    state.weather.snapshot = {
      cycle: COLD.every,
      season: "Winter",
      degrees: FREEZING,
      windStrength: 0,
    };
    spawnCells(engine, [{ x: 2, y: 2, essenceId: "mushroom" }]);
    state.clock.cycle = COLD.every;
    state.clock.cycleOpened = true;

    weatherEffectsSystem(state);

    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE - COLD.lifeLoss);
    expect(state.plants.condemned.size).toBe(0);
  });

  it("kills a cell whose life is depleted by weather and runs its death hooks", () => {
    const engine = createTestEngineWith([
      {
        id: "test-death-mark",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onDeath: [
          {
            type: "modifier:add",
            target: { x: 1, y: 0 },
            key: "tombstone",
            attribute: "degrees",
            operation: "add",
            value: 1,
            lifetime: { type: "permanent" },
          },
        ],
      },
    ]);
    forceDegrees(engine, FREEZING);
    spawnCells(engine, [
      {
        x: 2,
        y: 2,
        essenceId: "mushroom",
        // Un seul coup de froid la laisse sans vie.
        life: COLD.lifeLoss,
        behaviors: [{ behaviorId: "test-death-mark", inheritanceRemaining: 0 }],
      },
    ]);
    openCycle(engine, COLD.every);

    expect(livingPositions(engine)).toEqual([]);
    expect(
      modifiersAt(engine.state.attributes, 3, 2).map(({ key }) => key),
    ).toEqual(["tombstone"]);
  });

  it("condemns a cell the weather leaves without life, without removing it", () => {
    // Le système seul : il décide du coup, la règle de mort fait le reste.
    const engine = createTestEngine();
    const { state } = engine;
    state.weather.snapshot = {
      cycle: COLD.every,
      season: "Winter",
      degrees: FREEZING,
      windStrength: 0,
    };
    spawnCells(engine, [
      { x: 2, y: 2, essenceId: "mushroom", life: COLD.lifeLoss },
    ]);
    state.clock.cycle = COLD.every;
    state.clock.cycleOpened = true;

    weatherEffectsSystem(state);

    expect(lifeAt(engine, 2, 2)).toBe(0);
    expect([...state.plants.condemned]).toEqual([indexOf(state.board, 2, 2)]);
  });

  it("spares a damage-immune cell from the weather and halves a half reduction", () => {
    const engine = createTestEngineWith([
      {
        id: "test-half-armour",
        kind: "cell.modifiers",
        inheritableScore: 0,
        modifiers: [
          { attribute: "damageResistance", operation: "add", value: 0.5 },
        ],
      },
    ]);
    forceDegrees(engine, FREEZING);
    spawnCells(engine, [
      { x: 1, y: 1, essenceId: "mushroom" },
      {
        x: 3,
        y: 3,
        essenceId: "mushroom",
        behaviors: [
          {
            behaviorId: FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID,
            inheritanceRemaining: 0,
          },
        ],
      },
      {
        x: 5,
        y: 5,
        essenceId: "mushroom",
        behaviors: [
          { behaviorId: "test-half-armour", inheritanceRemaining: 0 },
        ],
      },
    ]);
    openCycle(engine, COLD.every);

    expect(lifeAt(engine, 1, 1)).toBe(FULL_LIFE - COLD.lifeLoss);
    expect(lifeAt(engine, 3, 3)).toBe(FULL_LIFE);
    expect(lifeAt(engine, 5, 5)).toBe(FULL_LIFE - COLD.lifeLoss / 2);
  });

  it("cools the neighbours of a tree below the cold threshold of a mushroom", () => {
    if (TREE_AURA.type !== "modifier:add") throw new Error("unexpected aura");
    // Juste au-dessus du seuil : seule l'aura de l'arbre fait passer dessous.
    const degrees = COLD.thresholdDegrees + 1;
    expect(degrees + TREE_AURA.value).toBeLessThan(COLD.thresholdDegrees);
    const engine = createTestEngine();
    forceDegrees(engine, degrees);
    spawnCells(engine, [
      { x: 2, y: 2, essenceId: "tree" },
      { x: 3, y: 2, essenceId: "mushroom" },
      { x: 5, y: 5, essenceId: "mushroom" },
    ]);
    // Premier cycle : l'arbre pose son aura, hors cycle de dégâts.
    openCycle(engine, 1);
    expect(lifeAt(engine, 3, 2)).toBe(FULL_LIFE);

    openCycle(engine, COLD.every);
    expect(lifeAt(engine, 3, 2)).toBe(FULL_LIFE - COLD.lifeLoss);
    expect(lifeAt(engine, 5, 5)).toBe(FULL_LIFE);
  });
});
