import { describe, expect, it } from "vitest";
import {
  ATTRIBUTES,
  ATTRIBUTE_IDS,
  isAttributeId,
  isCellAttributeId,
  isModifiableAttributeId,
  isStoredCellAttributeId,
  isTileAttributeId,
  tileAttributeBase,
} from "@/shared/content/attributes";
import { resolveDamage } from "@/shared/content/effects";
import {
  aggregateAttribute,
  validateModifierDefinition,
  validateModifierLifetime,
  type ModifierDefinition,
} from "@/shared/content/modifiers";

const add = (
  value: number,
  attribute: ModifierDefinition["attribute"] = "degrees",
): ModifierDefinition => ({ attribute, operation: "add", value });
const percent = (
  value: number,
  attribute: ModifierDefinition["attribute"] = "degrees",
): ModifierDefinition => ({ attribute, operation: "percent", value });

describe("attribute table", () => {
  it("gives every attribute exactly one scope", () => {
    for (const id of ATTRIBUTE_IDS) {
      expect(isCellAttributeId(id)).toBe(ATTRIBUTES[id].scope === "cell");
      expect(isTileAttributeId(id)).toBe(ATTRIBUTES[id].scope === "tile");
    }
  });

  it("only stores the base of cell attributes", () => {
    for (const id of ATTRIBUTE_IDS) {
      if (isStoredCellAttributeId(id)) expect(isCellAttributeId(id)).toBe(true);
    }
  });

  it("keeps resources out of reach of modifiers", () => {
    expect(isModifiableAttributeId("life")).toBe(false);
    expect(isModifiableAttributeId("reproductionPoints")).toBe(false);
    expect(isModifiableAttributeId("maximumLife")).toBe(true);
    expect(() =>
      validateModifierDefinition({
        attribute: "life" as ModifierDefinition["attribute"],
        operation: "add",
        value: 1,
      }),
    ).toThrow(RangeError);
  });

  it("takes the base of a tile attribute from the weather, or from nothing", () => {
    const weather = { degrees: 21, windStrength: 7 };
    const calm = { degrees: 0, windStrength: 0 };

    expect(tileAttributeBase("degrees", weather)).toBe(weather.degrees);
    expect(tileAttributeBase("windStrength", weather)).toBe(
      weather.windStrength,
    );
    // Ce que la météo ne mesure pas part de zéro, quel que soit le temps.
    for (const id of ATTRIBUTE_IDS) {
      if (!isTileAttributeId(id) || id in weather) continue;
      expect(tileAttributeBase(id, weather)).toBe(0);
      expect(tileAttributeBase(id, calm)).toBe(0);
    }
    expect(tileAttributeBase("guard", weather)).toBe(0);
    expect(tileAttributeBase("silence", weather)).toBe(0);
  });

  it("recognises attribute ids, and nothing inherited from Object", () => {
    expect(isAttributeId("life")).toBe(true);
    expect(isAttributeId("mana")).toBe(false);
    expect(isAttributeId("toString")).toBe(false);
    expect(isAttributeId(undefined)).toBe(false);
  });
});

describe("aggregateAttribute", () => {
  it("returns the base without any modifier", () => {
    expect(aggregateAttribute("degrees", 12, [])).toBe(12);
  });

  it("adds, then scales: (base + Σ add) × (1 + Σ percent)", () => {
    expect(aggregateAttribute("degrees", 10, [add(-2)])).toBe(8);
    expect(aggregateAttribute("degrees", 10, [percent(0.5)])).toBe(15);
    expect(
      aggregateAttribute("degrees", 10, [add(2), percent(0.5), add(-4)]),
    ).toBe(12);
    expect(
      aggregateAttribute("degrees", 10, [percent(0.5), percent(0.25)]),
    ).toBe(17.5);
  });

  it("does not depend on the order of the modifiers", () => {
    const modifiers = [add(3), percent(-0.25), add(-1), percent(0.5)];
    const expected = aggregateAttribute("degrees", 20, modifiers);
    expect(aggregateAttribute("degrees", 20, [...modifiers].reverse())).toBe(
      expected,
    );
    expect(
      aggregateAttribute("degrees", 20, [
        modifiers[1]!,
        modifiers[3]!,
        modifiers[0]!,
        modifiers[2]!,
      ]),
    ).toBe(expected);
  });

  it("ignores the modifiers of another attribute", () => {
    expect(
      aggregateAttribute("degrees", 10, [add(5, "windStrength"), add(1)]),
    ).toBe(11);
  });

  it("keeps the value inside the bounds of the attribute", () => {
    expect(
      aggregateAttribute("maximumLife", 10, [add(-50, "maximumLife")]),
    ).toBe(ATTRIBUTES.maximumLife.minimum);
    // Sans borne, une valeur peut devenir négative.
    expect(aggregateAttribute("degrees", 10, [add(-50)])).toBe(-40);
  });

  it("resolves a hit against the damage resistance of its target", () => {
    const resistance = (ratio: number) => add(ratio, "damageResistance");
    const hit = (amount: number, modifiers: ModifierDefinition[]) =>
      resolveDamage(
        amount,
        aggregateAttribute("damageResistance", 0, modifiers),
      );
    expect(hit(10, [])).toBe(10);
    expect(hit(10, [resistance(0.5)])).toBe(5);
    expect(hit(10, [resistance(0.5), resistance(0.25)])).toBe(2.5);
    // Bornée à 100 % : au-delà, le coup est annulé, jamais retourné en soin.
    expect(hit(10, [resistance(0.75), resistance(0.75)])).toBe(0);
    expect(hit(42, [resistance(1)])).toBe(0);
    // Une résistance négative amplifie le coup.
    expect(hit(10, [resistance(-0.5)])).toBe(15);
    // Un montant négatif n'est pas un soin.
    expect(hit(-30, [])).toBe(0);
  });
});

describe("modifier validation", () => {
  it("accepts a well-formed modifier", () => {
    expect(() => validateModifierDefinition(add(1))).not.toThrow();
    expect(() => validateModifierDefinition(percent(-1))).not.toThrow();
  });

  it("refuses an unknown attribute, operation or a non-finite value", () => {
    expect(() =>
      validateModifierDefinition({
        ...add(1),
        attribute: "mana" as ModifierDefinition["attribute"],
      }),
    ).toThrow(RangeError);
    expect(() =>
      validateModifierDefinition({
        ...add(1),
        operation: "override" as ModifierDefinition["operation"],
      }),
    ).toThrow(RangeError);
    expect(() => validateModifierDefinition(add(Number.NaN))).toThrow(
      RangeError,
    );
    expect(() =>
      validateModifierDefinition(add(Number.POSITIVE_INFINITY)),
    ).toThrow(RangeError);
  });

  it("refuses a duration that is not a positive number of cycles", () => {
    expect(() =>
      validateModifierLifetime({ type: "cycles", duration: 3 }),
    ).not.toThrow();
    expect(() => validateModifierLifetime({ type: "permanent" })).not.toThrow();
    for (const duration of [0, -1, 1.5, Number.NaN]) {
      expect(() =>
        validateModifierLifetime({ type: "cycles", duration }),
      ).toThrow(RangeError);
    }
  });
});
