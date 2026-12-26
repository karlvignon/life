import { describe, expect, it } from "vitest";
import { resolveDamage } from "@/server/src/content/effects";
import {
  aggregateAttribute,
  type ModifierDefinition,
} from "@/server/src/content/modifiers";
import {
  validateBehaviorDefinition,
  type BehaviorDefinition,
  type CellModifiersBehaviorDefinition,
} from "@/server/src/content/behaviors";
import {
  BUILTIN_BEHAVIOR_DEFINITIONS,
  FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID,
} from "@/server/src/content/catalogs/builtinBehaviors";
import { BUILTIN_ESSENCE_DEFINITIONS } from "@/server/src/content/catalogs/builtinEssences";
import { defineEssence } from "@/server/src/content/essenceDefinitions";
import { BehaviorCatalog, EssenceCatalog } from "../../main";
import { innateModifiers } from "./InnateModifiers";

const HALF: CellModifiersBehaviorDefinition = {
  id: "reduction-0.5",
  kind: "cell.modifiers",
  inheritableScore: 0,
  modifiers: [{ attribute: "damageResistance", operation: "add", value: 0.5 }],
};
const TOUGH: CellModifiersBehaviorDefinition = {
  id: "tough",
  kind: "cell.modifiers",
  inheritableScore: 0,
  modifiers: [
    { attribute: "maximumLife", operation: "add", value: 20 },
    { attribute: "maximumLife", operation: "percent", value: 0.5 },
  ],
};

describe("innateModifiers", () => {
  it("collects the modifiers of cell.modifiers behaviors only", () => {
    const passive: BehaviorDefinition = {
      id: "blind-seeding",
      kind: "cell.passive",
      inheritableScore: 0,
    };
    expect(innateModifiers([passive])).toEqual([]);
    expect(innateModifiers([HALF, passive, TOUGH])).toEqual([
      ...HALF.modifiers,
      ...TOUGH.modifiers,
    ]);
  });

  it("makes fixtures immune to all damage", () => {
    const fixture = BUILTIN_ESSENCE_DEFINITIONS.find(
      ({ id }) => id === "fixture",
    )!;
    expect(fixture.modifierBehaviorIds).toContain(
      FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID,
    );
    const modifiers = innateModifiers(
      fixture.modifierBehaviorIds.map((id) =>
        BUILTIN_BEHAVIOR_DEFINITIONS.find((b) => b.id === id)!,
      ),
    );
    expect(
      resolveDamage(42, aggregateAttribute("damageResistance", 0, modifiers)),
    ).toBe(0);
  });
});

describe("cell.modifiers validation", () => {
  it("refuses a modifier a cell cannot carry", () => {
    expect(() => validateBehaviorDefinition(HALF)).not.toThrow();
    // Attribut de case : il se pose par un effet, pas sur une cellule.
    expect(() =>
      validateBehaviorDefinition({
        ...HALF,
        modifiers: [{ attribute: "degrees", operation: "add", value: 1 }],
      }),
    ).toThrow(RangeError);
    // Ressource : aucun modificateur ne s'y applique.
    expect(() =>
      validateBehaviorDefinition({
        ...HALF,
        modifiers: [
          {
            attribute: "life" as ModifierDefinition["attribute"],
            operation: "add",
            value: 1,
          },
        ],
      }),
    ).toThrow(RangeError);
    expect(() =>
      validateBehaviorDefinition({
        ...HALF,
        modifiers: [
          { attribute: "damageResistance", operation: "add", value: NaN },
        ],
      }),
    ).toThrow(RangeError);
  });

  it("refuses an essence whose modifier behavior declares no modifier", () => {
    const behaviors = new BehaviorCatalog(BUILTIN_BEHAVIOR_DEFINITIONS);
    expect(
      () =>
        new EssenceCatalog(
          [
            defineEssence({
              id: "odd",
              name: "Odd",
              color: 0,
              // Connu du catalogue, mais passif : il ne modifie rien.
              modifierBehaviorIds: ["blind-seeding"],
            }),
          ],
          behaviors,
        ),
    ).toThrow(RangeError);
  });
});
