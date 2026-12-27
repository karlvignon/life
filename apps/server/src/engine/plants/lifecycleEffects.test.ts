import { describe, expect, it } from "vitest";
import { squareGrid } from "@/shared/content/map/squareGrid";
import type {
  FormationHealDefinition,
  LifecycleEffectsDefinition,
} from "@/shared/content/behaviors";
import {
  collectHookEffects,
  isLifecycleDefinition,
  type EssenceAt,
  type LifecycleCell,
} from "./lifecycleEffects";

/** La grille des cellules de test : assez grande pour toutes leurs cibles. */
const GRID = squareGrid({ width: 12, height: 12 });
const EVERY = 3;
const HEAL_AMOUNT = 4;

function cell(overrides: Partial<LifecycleCell> = {}): LifecycleCell {
  return {
    x: 5,
    y: 5,
    essenceId: "tree",
    playerId: "p1",
    teamId: "blue",
    rotationDegrees: 0,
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

const FORMATION: FormationHealDefinition = {
  id: "test-formation",
  kind: "lifecycle.formation-heal",
  inheritableScore: 0,
  every: EVERY,
  amount: HEAL_AMOUNT,
  target: { x: 0, y: -1 },
  requiredNeighbors: [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
  ],
};

const EMPTY: EssenceAt = () => undefined;
/** Carte où seules les cases listées portent une essence. */
const board =
  (cells: Record<string, string>): EssenceAt =>
  (x, y) =>
    cells[`${x},${y}`];

describe("collectHookEffects", () => {
  it("resolves birth effects around the cell that triggers them", () => {
    const source = cell();
    expect(
      collectHookEffects(GRID, "birth", [HOOKS], source, 1, EMPTY),
    ).toEqual([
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
    const effects = collectHookEffects(
      GRID,
      "death",
      [HOOKS],
      cell(),
      1,
      EMPTY,
    );
    expect(effects.map(({ x, y }) => [x, y])).toEqual([
      [4, 5],
      [5, 4],
    ]);
  });

  it("fires cycle effects only on the cycles of their interval", () => {
    const at = (cycle: number) =>
      collectHookEffects(GRID, "cycle", [HOOKS], cell(), cycle, EMPTY);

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
      collectHookEffects(GRID, "cycle", [birthOnly], cell(), EVERY, EMPTY),
    ).toEqual([]);
    expect(
      collectHookEffects(GRID, "death", [birthOnly], cell(), 1, EMPTY),
    ).toEqual([]);
  });

  it("turns the targets with the cell", () => {
    const targetAt = (rotationDegrees: number) => {
      const [effect] = collectHookEffects(
        GRID,
        "birth",
        [HOOKS],
        cell({ rotationDegrees }),
        1,
        EMPTY,
      );
      return [effect.x, effect.y];
    };

    expect(targetAt(0)).toEqual([6, 5]);
    expect(targetAt(90)).toEqual([5, 6]);
    expect(targetAt(180)).toEqual([4, 5]);
    expect(targetAt(270)).toEqual([5, 4]);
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

    expect(
      collectHookEffects(GRID, "death", [spawner], source, 1, EMPTY),
    ).toEqual([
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
      EMPTY,
    );
    expect(effects.map(({ x, y }) => [x, y])).toEqual([
      [6, 5],
      [5, 7],
    ]);
  });

  describe("formation heal", () => {
    const complete = board({ "6,5": "tree", "4,5": "flora" });

    it("heals its target when every required neighbor is alive", () => {
      const source = cell();
      expect(
        collectHookEffects(GRID, "cycle", [FORMATION], source, EVERY, complete),
      ).toEqual([
        {
          kind: "attribute-effect",
          x: 5,
          y: 4,
          effect: { type: "heal", amount: HEAL_AMOUNT },
          source,
        },
      ]);
    });

    it("does nothing while a neighbor is missing", () => {
      expect(
        collectHookEffects(
          GRID,
          "cycle",
          [FORMATION],
          cell(),
          EVERY,
          board({ "6,5": "tree" }),
        ),
      ).toEqual([]);
    });

    it("only fires on the cycle hook, on its interval", () => {
      const at = (phase: "birth" | "cycle" | "death", cycle: number) =>
        collectHookEffects(GRID, phase, [FORMATION], cell(), cycle, complete);

      expect(at("birth", EVERY)).toEqual([]);
      expect(at("death", EVERY)).toEqual([]);
      expect(at("cycle", EVERY + 1)).toEqual([]);
      expect(at("cycle", EVERY * 2)).toHaveLength(1);
    });

    it("can demand a given essence from its neighbors", () => {
      const strict = { ...FORMATION, requiredEssenceId: "tree" };
      const heal = (essences: EssenceAt) =>
        collectHookEffects(GRID, "cycle", [strict], cell(), EVERY, essences);

      expect(heal(complete)).toEqual([]);
      expect(heal(board({ "6,5": "tree", "4,5": "tree" }))).toHaveLength(1);
    });

    it("turns the formation and its target with the cell", () => {
      // À 90°, les voisins requis passent au-dessus et au-dessous.
      const effects = collectHookEffects(
        GRID,
        "cycle",
        [FORMATION],
        cell({ rotationDegrees: 90 }),
        EVERY,
        board({ "5,6": "tree", "5,4": "tree" }),
      );
      expect(effects.map(({ x, y }) => [x, y])).toEqual([[6, 5]]);
    });
  });
});

describe("isLifecycleDefinition", () => {
  it("recognizes the behaviors that carry lifecycle hooks", () => {
    expect(isLifecycleDefinition(HOOKS)).toBe(true);
    expect(isLifecycleDefinition(FORMATION)).toBe(true);
    expect(
      isLifecycleDefinition({
        id: "passive",
        kind: "cell.passive",
        inheritableScore: 0,
      }),
    ).toBe(false);
  });
});
