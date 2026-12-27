import { describe, expect, it } from "vitest";
import { CARD_DEFINITIONS } from "@/shared/content/cards/Card.catalog";
import { CARD_POWERS } from "@/shared/content/cards/CardPower";
import {
  validateBehaviorDefinition,
  validateCellBehaviorDefinition,
  type CellBehaviorDefinition,
} from "@/shared/content/behaviors";
import {
  EFFECT_LIMITS,
  validateEffectDefinition,
  validateEffectDefinitions,
  type EffectDefinition,
} from "@/shared/content/effects";
import { createBehaviorCatalog, createEssenceCatalog } from "../main";
import {
  defineEssence,
  validateEssenceDefinition,
  type InitialCellState,
} from "@/shared/content/essenceDefinitions";
import { toBehaviorInstance } from "@/shared/content/behaviorInstances";

const SELF = { x: 0, y: 0 };

const VALID_EFFECTS: ReadonlyArray<EffectDefinition> = [
  { type: "spawn-essence", target: { x: 1, y: 0 }, essenceId: "flora" },
  { type: "damage", target: SELF, amount: 10 },
  { type: "heal", target: SELF, amount: 0 },
  { type: "attribute:add", target: SELF, attribute: "maximumLife", value: -5 },
  {
    type: "modifier:add",
    target: { x: 0, y: -1 },
    key: "aura",
    attribute: "degrees",
    operation: "percent",
    value: 0.25,
    lifetime: { type: "cycles", duration: 3 },
  },
  { type: "modifier:remove", target: SELF, key: "aura", source: "any" },
];

/** Contourne le typage : c'est ce qu'un client malveillant enverrait. */
const forged = (effect: Record<string, unknown>) => effect as EffectDefinition;

describe("validateEffectDefinition", () => {
  it("accepts every kind of well-formed effect", () => {
    for (const effect of VALID_EFFECTS) {
      expect(() => validateEffectDefinition(effect)).not.toThrow();
    }
  });

  it("refuses a target that is not a nearby integer offset", () => {
    const beyond = EFFECT_LIMITS.reach + 1;
    for (const target of [
      { x: beyond, y: 0 },
      { x: 0, y: -beyond },
      { x: 0.5, y: 0 },
      { x: Number.NaN, y: 0 },
    ]) {
      expect(() =>
        validateEffectDefinition({ type: "damage", target, amount: 1 }),
      ).toThrow(RangeError);
    }
    expect(() =>
      validateEffectDefinition({
        type: "damage",
        target: { x: EFFECT_LIMITS.reach, y: -EFFECT_LIMITS.reach },
        amount: 1,
      }),
    ).not.toThrow();
  });

  it("refuses a negative, non-finite or oversized amount", () => {
    for (const amount of [
      -1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      EFFECT_LIMITS.magnitude + 1,
    ]) {
      for (const type of ["damage", "heal"] as const) {
        expect(() =>
          validateEffectDefinition({ type, target: SELF, amount }),
        ).toThrow(RangeError);
      }
    }
  });

  it("only adds to an attribute whose base is stored", () => {
    for (const attribute of [
      "damageResistance",
      "seedRange",
      "degrees",
      "mana",
    ]) {
      expect(() =>
        validateEffectDefinition(
          forged({ type: "attribute:add", target: SELF, attribute, value: 1 }),
        ),
      ).toThrow(RangeError);
    }
    expect(() =>
      validateEffectDefinition({
        type: "attribute:add",
        target: SELF,
        attribute: "life",
        value: Number.NaN,
      }),
    ).toThrow(RangeError);
  });

  it("refuses a modifier on an unknown attribute or on a resource", () => {
    const modifier = {
      type: "modifier:add",
      target: SELF,
      key: "k",
      operation: "add",
      value: 1,
    };
    for (const attribute of ["mana", "life", "reproductionPoints"]) {
      expect(() =>
        validateEffectDefinition(forged({ ...modifier, attribute })),
      ).toThrow(RangeError);
    }
    // Attribut de case ou de cellule : les deux se modifient dans la durée.
    for (const attribute of ["degrees", "maximumLife", "damageResistance"]) {
      expect(() =>
        validateEffectDefinition(forged({ ...modifier, attribute })),
      ).not.toThrow();
    }
    expect(() =>
      validateEffectDefinition(
        forged({ ...modifier, attribute: "degrees", operation: "override" }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      validateEffectDefinition(
        forged({ ...modifier, attribute: "degrees", key: " " }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      validateEffectDefinition(
        forged({
          ...modifier,
          attribute: "degrees",
          lifetime: { type: "cycles", duration: 0 },
        }),
      ),
    ).toThrow(RangeError);
  });

  it("refuses an effect type it does not know", () => {
    expect(() =>
      validateEffectDefinition(forged({ type: "teleport", target: SELF })),
    ).toThrow(RangeError);
  });

  it("caps the number of effects of one trigger", () => {
    const effect: EffectDefinition = {
      type: "damage",
      target: SELF,
      amount: 1,
    };
    expect(() =>
      validateEffectDefinitions(
        Array.from({ length: EFFECT_LIMITS.effectsPerTrigger }, () => effect),
      ),
    ).not.toThrow();
    expect(() =>
      validateEffectDefinitions(
        Array.from(
          { length: EFFECT_LIMITS.effectsPerTrigger + 1 },
          () => effect,
        ),
      ),
    ).toThrow(RangeError);
  });
});

describe("validateCellBehaviorDefinition", () => {
  it("accepts every behavior the game ships with", () => {
    const shipped: CellBehaviorDefinition[] = [
      ...CARD_POWERS.map(({ behavior }) => behavior),
      ...CARD_DEFINITIONS.flatMap((card) => [
        ...(card.behaviors ?? []),
        ...(card.patterns?.square?.cells ?? []).flatMap(
          (cell) => cell.behaviors ?? [],
        ),
      ]),
    ];
    expect(shipped.length).toBeGreaterThan(0);
    for (const behavior of shipped) {
      expect(() => validateCellBehaviorDefinition(behavior)).not.toThrow();
    }
  });

  it("refuses a lifecycle behavior carrying an invalid effect", () => {
    const behavior = (hook: "onBirth" | "onDeath"): CellBehaviorDefinition => ({
      kind: "lifecycle.effects",
      id: "forged",
      inheritableScore: 0,
      [hook]: [{ type: "damage", target: SELF, amount: -1 }],
    });
    expect(() => validateCellBehaviorDefinition(behavior("onBirth"))).toThrow(
      RangeError,
    );
    expect(() => validateCellBehaviorDefinition(behavior("onDeath"))).toThrow(
      RangeError,
    );
    expect(() =>
      validateCellBehaviorDefinition({
        kind: "lifecycle.effects",
        id: "forged",
        inheritableScore: 0,
        onCycle: {
          every: 0,
          effects: [{ type: "damage", target: SELF, amount: 1 }],
        },
      }),
    ).toThrow(RangeError);
  });

  it("refuses an empty id or a bad inheritance score", () => {
    expect(() =>
      validateCellBehaviorDefinition({
        kind: "cell.modifiers",
        id: "",
        inheritableScore: 0,
        modifiers: [],
      }),
    ).toThrow(RangeError);
    expect(() =>
      validateCellBehaviorDefinition({
        kind: "cell.modifiers",
        id: "armour",
        inheritableScore: -2,
        modifiers: [],
      }),
    ).toThrow(RangeError);
  });

  it("only lets a cell carry modifiers of cell attributes", () => {
    const armour = (
      attribute: string,
      operation = "percent",
    ): CellBehaviorDefinition =>
      ({
        kind: "cell.modifiers",
        id: "armour",
        inheritableScore: 0,
        modifiers: [{ attribute, operation, value: -0.5 }],
      }) as CellBehaviorDefinition;
    expect(() =>
      validateCellBehaviorDefinition(armour("damageResistance")),
    ).not.toThrow();
    for (const attribute of ["degrees", "life", "mana"]) {
      expect(() => validateCellBehaviorDefinition(armour(attribute))).toThrow(
        RangeError,
      );
    }
  });
});

describe("what a card may give its cells", () => {
  it("refuses the rules that belong to essences, and unknown kinds", () => {
    const forged = (definition: object) => () =>
      validateCellBehaviorDefinition(definition as CellBehaviorDefinition);

    expect(
      forged({
        id: "forged-evolution",
        kind: "evolution.life-like",
        inheritableScore: 0,
        birthNeighborCounts: [1],
        survivalNeighborCounts: [0, 1, 2, 3, 4, 5, 6, 7, 8],
      }),
    ).toThrow("a cell cannot carry a behavior of kind evolution.life-like");
    expect(
      forged({
        id: "forged-weather",
        kind: "weather.max-degree-damage",
        inheritableScore: 0,
        thresholdDegrees: 0,
        every: 1,
        lifeLoss: 0,
      }),
    ).toThrow(RangeError);
    expect(
      forged({ id: "forged", kind: "cell.unknown", inheritableScore: 0 }),
    ).toThrow(RangeError);
  });

  it("lets a birth sequence repeat an offset, but not be empty or out of reach", () => {
    const sequence = (
      offsets: ReadonlyArray<{ x: number; y: number }>,
    ): CellBehaviorDefinition => ({
      kind: "cell.relative-sequence",
      id: "test-sequence",
      inheritableScore: -1,
      offsets,
    });

    expect(() =>
      validateCellBehaviorDefinition(
        sequence([
          { x: 0, y: 1 },
          { x: 0, y: 1 },
        ]),
      ),
    ).not.toThrow();
    expect(() => validateCellBehaviorDefinition(sequence([]))).toThrow(
      RangeError,
    );
    expect(() =>
      validateCellBehaviorDefinition(
        sequence([{ x: EFFECT_LIMITS.reach + 1, y: 0 }]),
      ),
    ).toThrow(RangeError);
  });

  it("wants a formation made of distinct neighbors", () => {
    const formation = (
      requiredNeighbors: ReadonlyArray<{ x: number; y: number }>,
    ): CellBehaviorDefinition => ({
      kind: "lifecycle.formation-heal",
      id: "test-formation",
      inheritableScore: 0,
      every: 1,
      amount: 1,
      target: SELF,
      requiredNeighbors,
    });

    expect(() =>
      validateCellBehaviorDefinition(formation([{ x: 1, y: 0 }])),
    ).not.toThrow();
    expect(() => validateCellBehaviorDefinition(formation([]))).toThrow(
      RangeError,
    );
    expect(() =>
      validateCellBehaviorDefinition(
        formation([
          { x: 1, y: 0 },
          { x: 1, y: 0 },
        ]),
      ),
    ).toThrow(RangeError);
  });
});

describe("modifiers behavior at the catalog boundary", () => {
  const ARMOUR: CellBehaviorDefinition = {
    kind: "cell.modifiers",
    id: "test-armour",
    inheritableScore: 1,
    modifiers: [
      { attribute: "damageResistance", operation: "add", value: 0.5 },
    ],
  };

  it("is held by the catalog as declared and carried by id", () => {
    expect(createBehaviorCatalog([ARMOUR]).get("test-armour")).toEqual(ARMOUR);
    expect(toBehaviorInstance(ARMOUR)).toEqual({
      behaviorId: "test-armour",
      inheritanceRemaining: 1,
    });
    expect(createBehaviorCatalog([ARMOUR]).get("test-armour").kind).toBe(
      "cell.modifiers",
    );
  });

  it("is refused by the catalog when an effect of the content is invalid", () => {
    expect(() =>
      createBehaviorCatalog([
        {
          kind: "lifecycle.effects",
          id: "forged",
          inheritableScore: 0,
          onBirth: [forged({ type: "damage", target: SELF, amount: -5 })],
        },
      ]),
    ).toThrow(RangeError);
    expect(() =>
      validateBehaviorDefinition({
        id: "forged",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onDeath: [forged({ type: "teleport", target: SELF })],
      }),
    ).toThrow(RangeError);
  });
});

describe("validateEssenceDefinition", () => {
  const essence = (initialState: Partial<InitialCellState>) =>
    defineEssence({ id: "test", name: "Test", color: 0, initialState });

  it("accepts every essence the game ships with", () => {
    const catalog = createEssenceCatalog(createBehaviorCatalog());
    for (const definition of catalog.values()) {
      expect(() => validateEssenceDefinition(definition)).not.toThrow();
    }
  });

  it("refuses an initial state outside the bounds of its attributes", () => {
    expect(() => essence({ life: 40, maximumLife: 40 })).not.toThrow();
    for (const initialState of [
      { life: 41, maximumLife: 40 },
      { life: -1 },
      { maximumLife: -1, life: -1 },
      { reproductionPoints: -1 },
      { life: Number.NaN },
    ]) {
      expect(() => essence(initialState)).toThrow(RangeError);
    }
  });
});
