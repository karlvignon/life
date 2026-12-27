import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CARD_SEED_RANGE_VALUE } from "./Card.catalog";
import { countCardPowers } from "./CardCost";
import { HEAL_POWER, POISON_POWER } from "./CardPower";
import { createCustomCard, type CustomCardCellDraft } from "./CustomCard";
import { SPROUT_2_RUNNER, TURNING_MUSHROOM_SEQUENCE } from "./EssenceBehaviors";
import { seedRangeBehavior } from "./SeedRange";

// Une règle, pas un prix : le barème des tests laisse passer cette carte.
vi.mock("./CardCostTable", () => import("../Testing/ruleCardCosts"));

function cell(
  x: number,
  y: number,
  overrides: Partial<CustomCardCellDraft> = {},
): CustomCardCellDraft {
  return { x, y, familyId: "mushroom", ...overrides };
}

describe("createCustomCard", () => {
  it("gives a cell the behaviors its assigned essence comes with", () => {
    const card = createCustomCard({
      id: "custom:turning",
      label: "Turning",
      cells: [
        cell(0, 0, { essenceId: "turning-mushroom" }),
        cell(1, 0, {
          essenceId: "turning-mushroom",
          powerIds: [HEAL_POWER.id],
        }),
        cell(2, 0),
      ],
    });

    expect(card.patterns?.square?.cells).toEqual([
      {
        x: 0,
        y: 0,
        essenceId: "turning-mushroom",
        behaviors: [TURNING_MUSHROOM_SEQUENCE],
      },
      {
        x: 1,
        y: 0,
        essenceId: "turning-mushroom",
        behaviors: [TURNING_MUSHROOM_SEQUENCE, HEAL_POWER.behavior],
      },
      { x: 2, y: 0 },
    ]);
    // Une essence n'est pas un pouvoir : elle a son propre prix.
    expect(countCardPowers(card.behaviors, card.patterns?.square?.cells)).toBe(
      1,
    );
  });

  it("gives each cell the essence of its family and the behaviors of its powers", () => {
    const card = createCustomCard({
      id: "custom:test",
      label: "Test",
      cells: [
        // Lue en premier (haut-gauche) : sa famille devient celle de la carte.
        cell(0, 0, { familyId: "flora", powerIds: [POISON_POWER.id] }),
        cell(1, 0, { familyId: "flora" }),
        cell(0, 1),
        cell(1, 1, {
          essenceId: "mushroom-sprout-2",
          powerIds: [HEAL_POWER.id],
        }),
      ],
    });

    expect(card.familyId).toBe("flora");
    expect(card.patterns?.square?.cells).toEqual([
      { x: 0, y: 0, behaviors: [POISON_POWER.behavior] },
      { x: 1, y: 0 },
      { x: 0, y: 1, essenceId: "mushroom" },
      {
        x: 1,
        y: 1,
        essenceId: "mushroom-sprout-2",
        behaviors: [SPROUT_2_RUNNER, HEAL_POWER.behavior],
      },
    ]);
    // Les pouvoirs restent sur leurs cases : la carte ne porte que sa portée.
    expect(card.behaviors).toEqual([
      seedRangeBehavior(DEFAULT_CARD_SEED_RANGE_VALUE),
    ]);
    // Le motif marque les cases à pouvoir ; le texte en donne la légende.
    expect(card.patterns?.square?.annotations).toEqual([
      { x: 0, y: 0, label: POISON_POWER.glyph, powerIds: [POISON_POWER.id] },
      { x: 1, y: 1, label: HEAL_POWER.glyph, powerIds: [HEAL_POWER.id] },
    ]);
    for (const { glyph, label } of [POISON_POWER, HEAL_POWER]) {
      expect(card.rulesText).toContain(`${glyph} = ${label}`);
    }
    expect(countCardPowers(card.behaviors, card.patterns?.square?.cells)).toBe(
      2,
    );
  });
});
