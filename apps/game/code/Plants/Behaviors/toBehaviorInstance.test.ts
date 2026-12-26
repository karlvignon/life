import { describe, expect, it } from "vitest";
import { seedRangeBehavior } from "@/server/src/content/cards/SeedRange";
import {
  BLIND_SEEDING_BEHAVIOR,
  type CellBehaviorDefinition,
} from "@/server/src/content/behaviors";
import { createBehaviorSet } from "../Components/BehaviorSet.component";
import { createBehaviorCatalog } from "../main";
import { toBehaviorInstance } from "@/server/src/content/behaviorInstances";

const SEQUENCE = {
  kind: "cell.relative-sequence",
  id: "test-sequence",
  inheritableScore: -1,
  // Une suite peut repasser par le même décalage.
  offsets: [
    { x: 1, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
  ],
} as const satisfies CellBehaviorDefinition;

const AURA: CellBehaviorDefinition = {
  kind: "lifecycle.effects",
  id: "test-aura",
  inheritableScore: 2,
  onBirth: [
    {
      type: "modifier:add",
      target: { x: 1, y: 0 },
      key: "test-aura",
      attribute: "degrees",
      operation: "add",
      value: -1,
    },
  ],
  onCycle: {
    every: 1,
    effects: [
      {
        type: "attribute:add",
        target: { x: 0, y: -1 },
        attribute: "reproductionPoints",
        value: 3,
      },
    ],
  },
};

const HEAL: CellBehaviorDefinition = {
  kind: "lifecycle.formation-heal",
  id: "test-heal",
  inheritableScore: 0,
  every: 2,
  amount: 5,
  target: { x: 0, y: -1 },
  requiredNeighbors: [
    { x: -1, y: 0 },
    { x: 1, y: 0 },
  ],
};

describe("toBehaviorInstance", () => {
  it("carries the seed range by id, inherited without limit", () => {
    const range = seedRangeBehavior(4);
    expect(toBehaviorInstance(range)).toEqual({
      behaviorId: range.id,
      inheritanceRemaining: -1,
    });
    // Une valeur, un comportement : deux portées ne se confondent pas.
    expect(seedRangeBehavior(4)).toBe(range);
    expect(seedRangeBehavior(3).id).not.toBe(range.id);
  });

  it("keeps blind seeding on the placed cell only", () => {
    expect(toBehaviorInstance(BLIND_SEEDING_BEHAVIOR)).toEqual({
      behaviorId: "blind-seeding",
      inheritanceRemaining: 0,
    });
  });

  it("references catalog behaviors by id with their inheritance budget", () => {
    expect(toBehaviorInstance(AURA)).toEqual({
      behaviorId: "test-aura",
      inheritanceRemaining: 2,
    });
    expect(toBehaviorInstance(HEAL)).toEqual({
      behaviorId: "test-heal",
      inheritanceRemaining: 0,
    });
  });

  it("starts a relative birth sequence at its first offset", () => {
    // La cellule ne porte que sa position : la suite reste dans la définition.
    expect(toBehaviorInstance(SEQUENCE)).toEqual({
      behaviorId: "test-sequence",
      inheritanceRemaining: -1,
      state: { kind: "sequence-cursor", cursor: 0 },
    });
  });

  it("produces instances a behavior set accepts", () => {
    const set = createBehaviorSet(
      [seedRangeBehavior(3), AURA, HEAL].map(toBehaviorInstance),
    );
    expect(set.behaviors.map(({ behaviorId }) => behaviorId)).toEqual([
      seedRangeBehavior(3).id,
      "test-aura",
      "test-heal",
    ]);
  });
});

describe("createBehaviorCatalog", () => {
  it("holds content behaviors exactly as declared: one vocabulary", () => {
    const catalog = createBehaviorCatalog([AURA, HEAL, SEQUENCE]);

    expect(catalog.get("test-aura")).toEqual(AURA);
    expect(catalog.get("test-heal")).toEqual(HEAL);
    // Une suite garde ses répétitions.
    expect(catalog.get("test-sequence")).toEqual(SEQUENCE);
  });

  it("freezes its own copy of a content behavior", () => {
    const declared = structuredClone(AURA);
    const held = createBehaviorCatalog([declared]).get("test-aura");

    expect(held).not.toBe(declared);
    expect(Object.isFrozen(held)).toBe(true);
    expect(Object.isFrozen(declared)).toBe(false);
  });

  it("already holds blind seeding, which content only refers to", () => {
    expect(createBehaviorCatalog().get(BLIND_SEEDING_BEHAVIOR.id)).toEqual(
      BLIND_SEEDING_BEHAVIOR,
    );
    expect(
      createBehaviorCatalog([BLIND_SEEDING_BEHAVIOR]).get(
        BLIND_SEEDING_BEHAVIOR.id,
      ),
    ).toEqual(BLIND_SEEDING_BEHAVIOR);
  });

  it("adds content behaviors to the builtin ones", () => {
    const catalog = createBehaviorCatalog([AURA, HEAL]);

    expect(catalog.has("test-aura")).toBe(true);
    expect(catalog.has("test-heal")).toBe(true);
    expect(catalog.has("conway-b3-s23")).toBe(true);
  });

  it("turns a seed range into an innate modifier of the seedRange attribute", () => {
    const range = seedRangeBehavior(4);
    expect(createBehaviorCatalog([range]).get(range.id)).toEqual({
      id: range.id,
      kind: "cell.modifiers",
      inheritableScore: -1,
      modifiers: [{ attribute: "seedRange", operation: "add", value: 4 }],
    });
    expect(() => seedRangeBehavior(-1)).toThrow(RangeError);
    expect(() => seedRangeBehavior(1.5)).toThrow(RangeError);
  });

  it("lets content replace a builtin behavior of the same id", () => {
    const catalog = createBehaviorCatalog([
      { ...AURA, id: "tree-temperature-aura", inheritableScore: 7 },
    ]);

    expect(catalog.get("tree-temperature-aura").inheritableScore).toBe(7);
  });
});
