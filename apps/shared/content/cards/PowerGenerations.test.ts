import { describe, expect, it } from "vitest";
import { GRID_KINDS } from "../map/mapGrid";
import { createMatchContent } from "../matchContent";
import type { CardDefinition } from "./Card.type";
import { cardPattern } from "./CardPattern";
import { POISON_POWER, VITALITY_POWER } from "./CardPower";
import { seedRangeBehavior } from "./SeedRange";

const RANGE = seedRangeBehavior(1);

function drawn(overrides: Partial<CardDefinition> = {}): CardDefinition {
  return {
    id: "test:card",
    familyId: "mushroom",
    label: "Test",
    patterns: { square: cardPattern("x=1;y=1;cells=1") },
    behaviors: [RANGE, VITALITY_POWER.behavior],
    ...overrides,
  } as CardDefinition;
}

describe.each(GRID_KINDS)(
  "the generations a card sets, on %s cells",
  (grid) => {
    const create = (definition: CardDefinition) =>
      createMatchContent({}, [], grid).cards.addCard(definition);

    it("replaces those of its powers, and leaves its seed range alone", () => {
      expect(create(drawn({ powerGenerations: 3 })).behaviors).toEqual([
        { behaviorId: RANGE.id, inheritanceRemaining: -1 },
        { behaviorId: VITALITY_POWER.behavior.id, inheritanceRemaining: 3 },
      ]);
      expect(create(drawn()).behaviors[1]!.inheritanceRemaining).toBe(
        VITALITY_POWER.behavior.inheritableScore,
      );
    });

    it("reaches the powers of a single tile, and of a behavior card", () => {
      const onTile = create(
        drawn({
          behaviors: [RANGE],
          patterns: {
            square: {
              width: 1,
              height: 1,
              cells: [{ x: 0, y: 0, behaviors: [POISON_POWER.behavior] }],
            },
          },
          powerGenerations: 0,
        } as Partial<CardDefinition>),
      );
      expect(onTile.pattern.getCells()[0]!.behaviors).toEqual([
        { behaviorId: POISON_POWER.behavior.id, inheritanceRemaining: 0 },
      ]);

      const graft = create(
        drawn({
          behaviors: undefined,
          graft: { powerId: POISON_POWER.id },
          powerGenerations: 4,
        }),
      );
      expect(graft.graft!.behavior.inheritanceRemaining).toBe(4);
    });

    it("does not change what the card costs", () => {
      expect(create(drawn({ powerGenerations: 3 })).staminaCost).toBe(
        create(drawn()).staminaCost,
      );
    });

    it("refuses what no card may set", () => {
      for (const powerGenerations of [-2, 1.5]) {
        expect(() => create(drawn({ powerGenerations }))).toThrow(RangeError);
      }
      expect(() =>
        create(drawn({ behaviors: [RANGE], powerGenerations: 1 })),
      ).toThrow("a power it does not give");
    });
  },
);
