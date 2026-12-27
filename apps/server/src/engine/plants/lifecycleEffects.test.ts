import { describe, expect, it } from "vitest";
import { squareGrid } from "@/shared/content/map/squareGrid";
import type { LifecycleEffectsDefinition } from "@/shared/content/behaviors";
import {
  collectHookEffects,
  isLifecycleDefinition,
  type LifecycleCell,
} from "./lifecycleEffects";

/** La grille des cellules de test : assez grande pour toutes leurs cibles. */
const GRID = squareGrid({ width: 12, height: 12 });
const EVERY = 3;

function cell(overrides: Partial<LifecycleCell> = {}): LifecycleCell {
  return {
    x: 5,
    y: 5,
    essenceId: "tree",
    playerId: "p1",
    teamId: "blue",
    lifeId: "life:1",
    behaviors: [],
    ...overrides,
  };
}

const damage = (x: number, y: number, amount: number) =>
  ({ type: "damage", target: { x, y }, amount }) as const;

const HOOKS: LifecycleEffectsDefinition = {
  id: "test-hooks",
  kind: "lifecycle.effects",
  inheritableScore: 0,
  onBirth: [damage(1, 0, 1)],
  onCycle: { every: EVERY, effects: [damage(0, 1, 2)] },
  onDeath: [damage(-1, 0, 3), damage(0, -1, 3)],
};

describe("collectHookEffects", () => {
  it("resolves birth effects around the cell that triggers them", () => {
    const source = cell();
    expect(collectHookEffects(GRID, "birth", [HOOKS], source, 1)).toEqual([
      {
        kind: "attribute-effect",
        x: 6,
        y: 5,
        effect: { type: "damage", amount: 1 },
        source,
      },
    ]);
  });

  it("keeps death effects in their declared order", () => {
    const effects = collectHookEffects(GRID, "death", [HOOKS], cell(), 1);
    expect(effects.map(({ x, y }) => [x, y])).toEqual([
      [4, 5],
      [5, 4],
    ]);
  });

  it("fires cycle effects only on the cycles of their interval", () => {
    const at = (cycle: number) =>
      collectHookEffects(GRID, "cycle", [HOOKS], cell(), cycle);

    expect(at(EVERY - 1)).toEqual([]);
    expect(at(EVERY)).toHaveLength(1);
    expect(at(EVERY + 1)).toEqual([]);
    expect(at(EVERY * 2)).toHaveLength(1);
  });

  it("fires nothing for a hook the behavior does not declare", () => {
    const birthOnly: LifecycleEffectsDefinition = {
      id: "birth-only",
      kind: "lifecycle.effects",
      inheritableScore: 0,
      onBirth: [damage(1, 0, 1)],
    };
    expect(
      collectHookEffects(GRID, "cycle", [birthOnly], cell(), EVERY),
    ).toEqual([]);
    expect(collectHookEffects(GRID, "death", [birthOnly], cell(), 1)).toEqual(
      [],
    );
  });

  it("turns a declared spawn into a birth, with its defaults", () => {
    const spawner: LifecycleEffectsDefinition = {
      id: "test-spawner",
      kind: "lifecycle.effects",
      inheritableScore: 0,
      onDeath: [
        { type: "spawn-essence", target: { x: 1, y: 1 }, essenceId: "flora" },
        {
          type: "spawn-essence",
          target: { x: 0, y: 0 },
          essenceId: "flora",
          collision: "replace",
          inheritSourceBehaviors: true,
        },
      ],
    };
    const source = cell();

    expect(collectHookEffects(GRID, "death", [spawner], source, 1)).toEqual([
      {
        kind: "spawn-cell",
        x: 6,
        y: 6,
        essenceId: "flora",
        collision: "if-empty",
        inheritSourceBehaviors: false,
        source,
      },
      {
        kind: "spawn-cell",
        x: 5,
        y: 5,
        essenceId: "flora",
        collision: "replace",
        inheritSourceBehaviors: true,
        source,
      },
    ]);
  });

  it("collects the effects of every behavior, in catalog order", () => {
    const second: LifecycleEffectsDefinition = {
      ...HOOKS,
      id: "second",
      onBirth: [damage(0, 2, 9)],
    };
    const effects = collectHookEffects(
      GRID,
      "birth",
      [HOOKS, second],
      cell(),
      1,
    );
    expect(effects.map(({ x, y }) => [x, y])).toEqual([
      [6, 5],
      [5, 7],
    ]);
  });
});

describe("isLifecycleDefinition", () => {
  it("recognizes the behaviors that carry lifecycle hooks", () => {
    expect(isLifecycleDefinition(HOOKS)).toBe(true);
    expect(
      isLifecycleDefinition({
        id: "passive",
        kind: "cell.passive",
        inheritableScore: 0,
      }),
    ).toBe(false);
  });
});
