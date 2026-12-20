import { describe, expect, it } from "vitest";
import type { CellBehaviorDefinition } from "@/shared/contracts/Behavior";
import { createBehaviorSet } from "../Components/BehaviorSet.component";
import { createBehaviorCatalog } from "../main";
import {
  toBehaviorDefinition,
  toBehaviorInstance,
} from "./behaviorDefinitionFactory";

const AURA: CellBehaviorDefinition = {
  type: "lifecycle-effects",
  id: "test-aura",
  inheritableScore: 2,
  onBirth: [
    {
      type: "modifier:add",
      target: { offsetX: 1, offsetY: 0 },
      key: "test-aura",
      property: "degrees",
      mode: "absolute",
      value: -1,
    },
  ],
  onCycle: {
    effects: [
      {
        type: "tile-data:add",
        target: { offsetX: 0, offsetY: -1 },
        property: "reproducibility",
        value: 3,
      },
    ],
  },
};

const HEAL: CellBehaviorDefinition = {
  type: "formation-heal",
  id: "test-heal",
  inheritableScore: 0,
  every: 2,
  amount: 5,
  target: { offsetX: 0, offsetY: -1 },
  requiredNeighbors: [
    { offsetX: -1, offsetY: 0 },
    { offsetX: 1, offsetY: 0 },
  ],
};

describe("toBehaviorInstance", () => {
  it("stores the seed range on the cell, inherited without limit", () => {
    expect(toBehaviorInstance({ type: "seed-range", value: 4 })).toEqual({
      behaviorId: "seed-range",
      inheritanceRemaining: -1,
      state: { value: 4 },
    });
  });

  it("keeps blind seeding on the placed cell only", () => {
    expect(toBehaviorInstance({ type: "blind-seeding" })).toEqual({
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
    expect(
      toBehaviorInstance({
        type: "relative-birth-sequence",
        inheritableScore: -1,
        offsets: [
          { offsetX: 1, offsetY: 0 },
          { offsetX: 0, offsetY: 1 },
        ],
      }),
    ).toEqual({
      behaviorId: "relative-birth-sequence",
      inheritanceRemaining: -1,
      state: {
        cursor: 0,
        offsets: [
          { x: 1, y: 0 },
          { x: 0, y: 1 },
        ],
      },
    });
  });

  it("produces instances a behavior set accepts", () => {
    const set = createBehaviorSet(
      [{ type: "seed-range", value: 3 } as const, AURA, HEAL].map(
        toBehaviorInstance,
      ),
    );
    expect(set.behaviorIds).toEqual(["seed-range", "test-aura", "test-heal"]);
  });
});

describe("toBehaviorDefinition", () => {
  it("has no catalog definition for behaviors that are pure cell data", () => {
    expect(toBehaviorDefinition({ type: "seed-range", value: 4 })).toBeNull();
    expect(toBehaviorDefinition({ type: "blind-seeding" })).toBeNull();
    expect(
      toBehaviorDefinition({
        type: "relative-birth-sequence",
        inheritableScore: 0,
        offsets: [],
      }),
    ).toBeNull();
  });

  it("converts lifecycle effects to grid offsets and cell-state properties", () => {
    expect(toBehaviorDefinition(AURA)).toEqual({
      id: "test-aura",
      kind: "lifecycle.effects",
      inheritableScore: 2,
      onBirth: [
        {
          type: "modifier:add",
          target: { x: 1, y: 0 },
          key: "test-aura",
          property: "degrees",
          mode: "absolute",
          value: -1,
        },
      ],
      onCycle: {
        every: 1,
        effects: [
          {
            type: "cell-state:add",
            target: { x: 0, y: -1 },
            property: "reproductionPoints",
            value: 3,
          },
        ],
      },
      onDeath: undefined,
    });
  });

  it("converts a formation heal", () => {
    expect(toBehaviorDefinition(HEAL)).toEqual({
      id: "test-heal",
      kind: "lifecycle.formation-heal",
      inheritableScore: 0,
      every: 2,
      amount: 5,
      target: { x: 0, y: -1 },
      requiredNeighbors: [
        { x: -1, y: 0 },
        { x: 1, y: 0 },
      ],
      requiredEssenceId: undefined,
    });
  });
});

describe("createBehaviorCatalog", () => {
  it("adds content behaviors to the builtin ones", () => {
    const catalog = createBehaviorCatalog([AURA, HEAL]);

    expect(catalog.has("test-aura")).toBe(true);
    expect(catalog.has("test-heal")).toBe(true);
    expect(catalog.has("conway-b3-s23")).toBe(true);
    expect(catalog.has("seed-range")).toBe(true);
  });

  it("lets content replace a builtin behavior of the same id", () => {
    const catalog = createBehaviorCatalog([
      { ...AURA, id: "tree-temperature-aura", inheritableScore: 7 },
    ]);

    expect(catalog.get("tree-temperature-aura").inheritableScore).toBe(7);
  });
});
