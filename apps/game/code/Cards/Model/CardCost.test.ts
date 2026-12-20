import { describe, expect, it } from "vitest";
import {
  assignedEssenceIds,
  CARD_COST,
  CARD_POWER_BEHAVIOR_TYPES,
  computeCardCost,
  countCardPowers,
} from "@/shared/cards/CardCost";
import {
  createCustomCard,
  CUSTOM_CARD_GRID_SIZE,
  customCardCost,
  customCardIssues,
  type CustomCardDraft,
} from "@/shared/cards/CustomCard";

const SEED_RANGE = { type: "seed-range", value: 3 } as const;
const POWER = {
  type: "lifecycle-effects",
  id: "power",
  inheritableScore: 0,
} as const;

function draft(overrides: Partial<CustomCardDraft> = {}): CustomCardDraft {
  return {
    id: "custom:test",
    label: "Test",
    familyId: "mushroom",
    cells: [],
    ...overrides,
  };
}

/** Les `count` premières cases de la grille de création, ligne par ligne. */
function gridCells(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    x: index % CUSTOM_CARD_GRID_SIZE,
    y: Math.floor(index / CUSTOM_CARD_GRID_SIZE),
  }));
}

describe("computeCardCost", () => {
  it("starts at zero and adds up cells, assigned essences and powers", () => {
    expect(computeCardCost({ cellCount: 0 })).toBe(0);
    expect(computeCardCost({ cellCount: 3 })).toBe(3 * CARD_COST.cell);
    expect(
      computeCardCost({
        cellCount: 2,
        assignedEssenceCount: 1,
        powerCount: 2,
      }),
    ).toBe(
      2 * CARD_COST.cell + CARD_COST.assignedEssence + 2 * CARD_COST.power,
    );
  });

  it("charges an assigned essence once, and never the family essence", () => {
    expect(
      assignedEssenceIds(
        [
          {},
          { essenceId: "mushroom" },
          { essenceId: "mushroom-sprout" },
          { essenceId: "mushroom-sprout" },
          { essenceId: "turning-mushroom" },
        ],
        "mushroom",
      ),
    ).toEqual(["mushroom-sprout", "turning-mushroom"]);
  });

  it("counts only the power behaviors of a card", () => {
    expect(countCardPowers()).toBe(0);
    expect(
      countCardPowers([SEED_RANGE, { type: "blind-seeding" }, POWER, POWER]),
    ).toBe(2);
    expect(CARD_POWER_BEHAVIOR_TYPES).not.toContain("seed-range");
  });
});

describe("custom card", () => {
  it("starts at zero and is not a card yet", () => {
    const empty = draft({ familyId: null });

    expect(customCardCost(empty)).toBe(0);
    expect(customCardIssues(empty)).toEqual(["missing-family", "no-cell"]);
    expect(() => createCustomCard(empty)).toThrow("missing-family, no-cell");
  });

  it("costs its cells plus each assigned essence once", () => {
    const cells = [
      { x: 0, y: 0 },
      { x: 1, y: 0, essenceId: "mushroom-sprout" },
      { x: 2, y: 0, essenceId: "mushroom-sprout" },
      // L'essence de la famille n'est pas une essence assignée.
      { x: 3, y: 0, essenceId: "mushroom" },
    ];

    expect(customCardCost(draft({ cells }))).toBe(
      4 * CARD_COST.cell + CARD_COST.assignedEssence,
    );
    expect(customCardIssues(draft({ cells }))).toEqual([]);
  });

  it("refuses a card above the maximum cost", () => {
    const affordableCells = Math.floor(CARD_COST.maximum / CARD_COST.cell);
    const gridSlots = CUSTOM_CARD_GRID_SIZE ** 2;
    const cells = gridCells(Math.min(affordableCells, gridSlots));
    expect(customCardIssues(draft({ cells }))).toEqual([]);

    // Assez d'essences assignées pour dépasser le maximum à coup sûr.
    const extraEssences = Math.floor(
      (CARD_COST.maximum - customCardCost(draft({ cells }))) /
        CARD_COST.assignedEssence,
    );
    const overBudget = cells.map((cell, index) =>
      index <= extraEssences
        ? { ...cell, essenceId: `essence-${index}` }
        : cell,
    );
    expect(customCardCost(draft({ cells: overBudget }))).toBeGreaterThan(
      CARD_COST.maximum,
    );
    expect(customCardIssues(draft({ cells: overBudget }))).toEqual([
      "over-budget",
    ]);
  });

  it("refuses cells outside the creation grid or placed twice", () => {
    expect(
      customCardIssues(draft({ cells: [{ x: CUSTOM_CARD_GRID_SIZE, y: 0 }] })),
    ).toEqual(["cell-outside-grid"]);
    expect(customCardIssues(draft({ cells: [{ x: 0, y: -1 }] }))).toEqual([
      "cell-outside-grid",
    ]);
    expect(
      customCardIssues(
        draft({
          cells: [
            { x: 1, y: 1 },
            { x: 1, y: 1 },
          ],
        }),
      ),
    ).toEqual(["duplicate-cell"]);
  });

  it("becomes a card cropped on its cells, with the default seed range", () => {
    const last = CUSTOM_CARD_GRID_SIZE - 1;
    const card = createCustomCard(
      draft({
        cells: [
          { x: last, y: last },
          { x: last - 1, y: last - 1, essenceId: "mushroom-sprout" },
        ],
      }),
    );

    expect(card).toMatchObject({
      id: "custom:test",
      familyId: "mushroom",
      label: "Test",
      pattern: {
        width: 2,
        height: 2,
        cells: [
          { x: 0, y: 0, essenceId: "mushroom-sprout" },
          { x: 1, y: 1 },
        ],
      },
      behaviors: [{ type: "seed-range" }],
    });
  });
});
