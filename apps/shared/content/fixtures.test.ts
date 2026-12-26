import { describe, expect, it } from "vitest";
import {
  NO_INHERITANCE,
  validateBehaviorDefinition,
  validateCellBehaviorDefinition,
  type BehaviorDefinition,
  type CapturableBehaviorDefinition,
} from "./behaviors";
import { createBehaviorCatalog } from "./catalogs/BehaviorCatalog";
import { FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID } from "./catalogs/builtinBehaviors";
import { declaredSeedRange } from "./cards/SeedRange";
import {
  FIXTURE_BEHAVIORS,
  SACRED_TREE_CAPTURE_BEHAVIOR,
  SACRED_TREE_CAPTURE_CYCLES,
  SACRED_TREE_ESSENCE_ID,
  SACRED_TREE_FIXTURE,
  SACRED_TREE_GRANTED_BEHAVIORS,
  SACRED_TREE_POINT_BEHAVIOR,
  SACRED_TREE_POINTS,
  SACRED_TREE_SEED_RANGE,
  SPAWN_FIXTURE,
} from "./fixtures";
import { createMatchContent } from "./matchContent";

const capturable = (
  override: Partial<CapturableBehaviorDefinition> = {},
): CapturableBehaviorDefinition => ({
  id: "test-capturable",
  kind: "cell.capturable",
  inheritableScore: NO_INHERITANCE,
  condition: { type: "surrounded", cycles: 3 },
  grants: [],
  ...override,
});

describe("fixtures", () => {
  it("are made of an essence and behaviors every match knows", () => {
    const { essences, behaviors } = createMatchContent();

    for (const fixture of [SPAWN_FIXTURE, SACRED_TREE_FIXTURE]) {
      expect(essences.has(fixture.essenceId)).toBe(true);
      for (const behavior of fixture.behaviors) {
        expect(behaviors.get(behavior.id)).toEqual(behavior);
      }
    }
    for (const behavior of FIXTURE_BEHAVIORS) {
      expect(behaviors.get(behavior.id)).toEqual(behavior);
    }
  });

  it("make the sacred tree a fixture as protected as the spawn", () => {
    const { essences } = createMatchContent();
    const spawn = essences.get(SPAWN_FIXTURE.essenceId);
    const tree = essences.get(SACRED_TREE_ESSENCE_ID);

    expect(tree.familyId).toBe(spawn.familyId);
    expect(tree.modifierBehaviorIds).toEqual(spawn.modifierBehaviorIds);
    expect(tree.modifierBehaviorIds).toContain(
      FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID,
    );
    // Inerte : ni naissance, ni météo, ni carte pour la poser.
    expect(tree.evolutionBehaviorIds).toEqual([]);
    expect(tree.weatherBehaviorIds).toEqual([]);
    expect(tree.assignable).toBe(false);
  });

  it("let a sacred tree be captured by whoever surrounds it long enough", () => {
    expect(SACRED_TREE_FIXTURE.behaviors).toEqual([
      SACRED_TREE_CAPTURE_BEHAVIOR,
    ]);
    expect(SACRED_TREE_CAPTURE_BEHAVIOR.condition).toEqual({
      type: "surrounded",
      cycles: SACRED_TREE_CAPTURE_CYCLES,
    });
  });

  it("grant a captured sacred tree its seed range and its point", () => {
    expect(SACRED_TREE_CAPTURE_BEHAVIOR.grants).toEqual(
      SACRED_TREE_GRANTED_BEHAVIORS.map(({ id }) => id),
    );
    expect(declaredSeedRange(SACRED_TREE_GRANTED_BEHAVIORS)).toBe(
      SACRED_TREE_SEED_RANGE,
    );
    expect(SACRED_TREE_GRANTED_BEHAVIORS).toContain(SACRED_TREE_POINT_BEHAVIOR);
    expect(SACRED_TREE_POINT_BEHAVIOR.points).toBe(SACRED_TREE_POINTS);
    // Rien de tout cela avant la capture.
    expect(declaredSeedRange(SACRED_TREE_FIXTURE.behaviors)).toBeNull();
  });
});

describe("a capturable behavior", () => {
  it("is something a cell can carry", () => {
    expect(() => validateCellBehaviorDefinition(capturable())).not.toThrow();
    expect(() =>
      validateCellBehaviorDefinition(SACRED_TREE_POINT_BEHAVIOR),
    ).not.toThrow();
  });

  it.each<[string, Partial<CapturableBehaviorDefinition>]>([
    ["no cycle to hold", { condition: { type: "surrounded", cycles: 0 } }],
    ["half a cycle", { condition: { type: "surrounded", cycles: 1.5 } }],
    [
      "a condition the game does not know",
      { condition: { type: "wished-for", cycles: 1 } as never },
    ],
    ["the same grant twice", { grants: ["a", "a"] }],
    ["an empty grant", { grants: [" "] }],
    ["itself as a grant", { grants: ["test-capturable"] }],
  ])("is refused with %s", (_, override) => {
    expect(() => validateBehaviorDefinition(capturable(override))).toThrow(
      RangeError,
    );
  });

  it("can only grant behaviors that exist and that a cell can carry", () => {
    const unknown = capturable({ grants: ["no-such-behavior"] });
    const evolution = capturable({ grants: ["conway-b3-s23"] });
    const fine = capturable({ grants: [SACRED_TREE_POINT_BEHAVIOR.id] });

    expect(() => createBehaviorCatalog([unknown])).toThrow(/no cell can carry/);
    expect(() => createBehaviorCatalog([evolution])).toThrow(
      /no cell can carry/,
    );
    expect(createBehaviorCatalog([fine]).get(fine.id)).toEqual(fine);
  });
});

describe("a score behavior", () => {
  it.each([-1, 0.5, Number.NaN])("is refused with %s points", (points) => {
    const definition: BehaviorDefinition = {
      ...SACRED_TREE_POINT_BEHAVIOR,
      points,
    };

    expect(() => validateBehaviorDefinition(definition)).toThrow(RangeError);
  });
});
