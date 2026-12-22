import { describe, expect, it } from "vitest";
import { BLIND_SEEDING_BEHAVIOR } from "@/shared/contracts/Behavior";
import { DEFAULT_CARD_SEED_RANGE_VALUE } from "@/shared/cards/Card.catalog";
import {
  assignedEssenceIds,
  CARD_COST,
  computeCardCost,
  countCardPowers,
  FREE_CARD_ATTRIBUTES,
} from "@/shared/cards/CardCost";
import {
  createCustomCard,
  CUSTOM_CARD_GRID_SIZE,
  customCardCost,
  customCardIssues,
  type CustomCardCellDraft,
  type CustomCardDraft,
} from "@/shared/cards/CustomCard";
import {
  CARD_POWERS,
  cardPowersOfFamily,
  EXPLOSIVE_POWER,
  getCardPower,
  HEAL_POWER,
  POISON_POWER,
} from "@/shared/cards/CardPower";
import { declaredSeedRange, seedRangeBehavior } from "@/shared/cards/SeedRange";

const SEED_RANGE = seedRangeBehavior(3);
const POWER = {
  kind: "lifecycle.effects",
  id: "power",
  inheritableScore: 0,
} as const;
const OTHER_POWER = { ...POWER, id: "other-power" } as const;

function draft(overrides: Partial<CustomCardDraft> = {}): CustomCardDraft {
  return { id: "custom:test", label: "Test", cells: [], ...overrides };
}

/** Cellule de champignon, sauf précision. */
function cell(
  x: number,
  y: number,
  overrides: Partial<CustomCardCellDraft> = {},
): CustomCardCellDraft {
  return { x, y, familyId: "mushroom", ...overrides };
}

/** Les `count` premières cases de la grille de création, ligne par ligne. */
function gridCells(count: number) {
  return Array.from({ length: count }, (_, index) =>
    cell(
      index % CUSTOM_CARD_GRID_SIZE,
      Math.floor(index / CUSTOM_CARD_GRID_SIZE),
    ),
  );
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

  it("charges an assigned essence once, and never a family essence", () => {
    expect(
      assignedEssenceIds(
        [
          {},
          { essenceId: "mushroom" },
          { essenceId: "flora" },
          { essenceId: "mushroom-sprout" },
          { essenceId: "mushroom-sprout" },
          { essenceId: "turning-mushroom" },
        ],
        ["mushroom", "flora"],
      ),
    ).toEqual(["mushroom-sprout", "turning-mushroom"]);
    // Sans essence gratuite déclarée, toute essence nommée est payée.
    expect(assignedEssenceIds([{}, { essenceId: "mushroom" }])).toEqual([
      "mushroom",
    ]);
  });

  it("counts each power of a card once, on the card or on its cells", () => {
    expect(countCardPowers()).toBe(0);
    expect(countCardPowers([SEED_RANGE, BLIND_SEEDING_BEHAVIOR, POWER])).toBe(
      1,
    );
    // La portée de semis est un modificateur gratuit, pas un pouvoir.
    expect(FREE_CARD_ATTRIBUTES).toContain("seedRange");
    expect(countCardPowers([SEED_RANGE, seedRangeBehavior(5)])).toBe(0);

    // Deux cases qui portent le même pouvoir ne le paient qu'une fois, et un
    // pouvoir déjà donné par la carte n'est pas repayé par une case.
    expect(
      countCardPowers(
        [SEED_RANGE, POWER],
        [
          {},
          { behaviors: [POWER, OTHER_POWER] },
          { behaviors: [OTHER_POWER, SEED_RANGE] },
        ],
      ),
    ).toBe(2);
  });
});

describe("innate modifiers on a card", () => {
  it("are charged as a power, like any behavior with an id", () => {
    const armour = {
      kind: "cell.modifiers",
      id: "armour",
      inheritableScore: 0,
      modifiers: [
        { attribute: "damageResistance", operation: "add", value: 0.5 },
      ],
    } as const;
    expect(countCardPowers([SEED_RANGE, armour])).toBe(1);
    expect(countCardPowers([armour, POWER], [{ behaviors: [armour] }])).toBe(2);
  });
});

describe("card powers", () => {
  it("have unique ids, glyphs and behaviors", () => {
    const unique = (values: ReadonlyArray<string>) => new Set(values).size;

    expect(unique(CARD_POWERS.map(({ id }) => id))).toBe(CARD_POWERS.length);
    expect(unique(CARD_POWERS.map(({ glyph }) => glyph))).toBe(
      CARD_POWERS.length,
    );
    expect(unique(CARD_POWERS.map(({ behavior }) => behavior.id))).toBe(
      CARD_POWERS.length,
    );
    // Tout pouvoir est un comportement payant.
    expect(countCardPowers(CARD_POWERS.map(({ behavior }) => behavior))).toBe(
      CARD_POWERS.length,
    );
  });

  it("are offered to the cells of their own families only", () => {
    expect(getCardPower(POISON_POWER.id)).toBe(POISON_POWER);
    expect(getCardPower("ghost")).toBeUndefined();

    expect(cardPowersOfFamily("flora")).toContain(POISON_POWER);
    expect(cardPowersOfFamily("flora")).not.toContain(HEAL_POWER);
    expect(cardPowersOfFamily("mushroom")).toContain(HEAL_POWER);
    expect(cardPowersOfFamily("fixture")).toEqual([]);
    for (const power of CARD_POWERS) {
      expect(power.familyIds.length).toBeGreaterThan(0);
    }
  });
});

describe("custom card", () => {
  it("starts at zero and is not a card yet", () => {
    const empty = draft();

    expect(customCardCost(empty)).toBe(0);
    expect(customCardIssues(empty)).toEqual(["no-cell"]);
    expect(() => createCustomCard(empty)).toThrow(
      "Custom card custom:test is not valid: no-cell",
    );
  });

  it("costs its cells plus each assigned essence once", () => {
    const cells = [
      cell(0, 0),
      cell(1, 0, { essenceId: "mushroom-sprout" }),
      cell(2, 0, { essenceId: "mushroom-sprout" }),
      // L'essence de la famille n'est pas une essence assignée.
      cell(3, 0, { essenceId: "mushroom" }),
    ];

    expect(customCardCost(draft({ cells }))).toBe(
      4 * CARD_COST.cell + CARD_COST.assignedEssence,
    );
    expect(customCardIssues(draft({ cells }))).toEqual([]);
  });

  it("lets each cell pick its family for free", () => {
    const cells = [
      cell(0, 0),
      cell(1, 0, { familyId: "flora" }),
      cell(2, 0, { familyId: "tree" }),
    ];

    expect(customCardCost(draft({ cells }))).toBe(3 * CARD_COST.cell);
    expect(customCardIssues(draft({ cells }))).toEqual([]);
    // Une famille inconnue, ou fermée à la création, est refusée.
    expect(
      customCardIssues(draft({ cells: [cell(0, 0, { familyId: "ghost" })] })),
    ).toEqual(["family-not-allowed"]);
    expect(
      customCardIssues(draft({ cells: [cell(0, 0, { familyId: "fixture" })] })),
    ).toEqual(["family-not-allowed"]);
  });

  it("charges each power once, whatever the number of cells carrying it", () => {
    const flora = { familyId: "flora" };
    const cells = [
      cell(0, 0, { ...flora, powerIds: [POISON_POWER.id] }),
      cell(1, 0, { ...flora, powerIds: [POISON_POWER.id, EXPLOSIVE_POWER.id] }),
      cell(2, 0, flora),
      cell(3, 0, { powerIds: [HEAL_POWER.id] }),
    ];

    expect(customCardCost(draft({ cells }))).toBe(
      4 * CARD_COST.cell + 3 * CARD_COST.power,
    );
    // Chaque pouvoir est ouvert à la famille de sa cellule.
    expect(customCardIssues(draft({ cells }))).not.toContain(
      "power-not-allowed",
    );
  });

  it("refuses a power unknown or closed to the family of its cell", () => {
    expect(
      customCardIssues(
        draft({ cells: [cell(0, 0, { powerIds: [POISON_POWER.id] })] }),
      ),
    ).toEqual(["power-not-allowed"]);
    expect(
      customCardIssues(
        draft({
          cells: [cell(0, 0, { familyId: "flora", powerIds: ["ghost"] })],
        }),
      ),
    ).toEqual(["power-not-allowed"]);
  });

  it("refuses a card exactly when its cost is above the maximum", () => {
    const isOverBudget = (cells: ReadonlyArray<CustomCardCellDraft>) =>
      customCardIssues(draft({ cells })).includes("over-budget");
    const gridSlots = CUSTOM_CARD_GRID_SIZE ** 2;

    // Autant de cellules nues que le maximum en paie : jamais au-dessus.
    const affordable = gridCells(
      Math.min(
        gridSlots,
        CARD_COST.cell > 0
          ? Math.floor(CARD_COST.maximum / CARD_COST.cell)
          : gridSlots,
      ),
    );
    expect(isOverBudget(affordable)).toBe(false);

    // La carte la plus chère possible : grille pleine, une essence assignée
    // différente par cellule et tous les pouvoirs de la famille.
    const powerIds = cardPowersOfFamily("flora").map(({ id }) => id);
    const fullest = gridCells(gridSlots).map((cell, index) => ({
      ...cell,
      familyId: "flora",
      essenceId: `essence-${index}`,
      powerIds,
    }));
    const cost = customCardCost(draft({ cells: fullest }));
    expect(cost).toBe(
      gridSlots * (CARD_COST.cell + CARD_COST.assignedEssence) +
        powerIds.length * CARD_COST.power,
    );
    expect(isOverBudget(fullest)).toBe(cost > CARD_COST.maximum);
  });

  it("refuses cells outside the creation grid or placed twice", () => {
    expect(
      customCardIssues(draft({ cells: [cell(CUSTOM_CARD_GRID_SIZE, 0)] })),
    ).toEqual(["cell-outside-grid"]);
    expect(customCardIssues(draft({ cells: [cell(0, -1)] }))).toEqual([
      "cell-outside-grid",
    ]);
    expect(
      customCardIssues(draft({ cells: [cell(1, 1), cell(1, 1)] })),
    ).toEqual(["duplicate-cell"]);
  });

  it("becomes a card cropped on its cells, with the default seed range", () => {
    const last = CUSTOM_CARD_GRID_SIZE - 1;
    const card = createCustomCard(
      draft({
        cells: [
          cell(last, last),
          cell(last - 1, last - 1, { essenceId: "mushroom-sprout" }),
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
      behaviors: [seedRangeBehavior(DEFAULT_CARD_SEED_RANGE_VALUE)],
    });
    expect(declaredSeedRange(card.behaviors)).toBe(
      DEFAULT_CARD_SEED_RANGE_VALUE,
    );
    // Sans pouvoir : ni comportement de case, ni texte de règle propre.
    expect(card.rulesText).toBeUndefined();
    expect(card.patternAnnotations).toBeUndefined();
    expect(card.pattern?.cells.every((cell) => !("behaviors" in cell))).toBe(
      true,
    );
  });

  it("gives each cell the essence of its family and the behaviors of its powers", () => {
    const card = createCustomCard(
      draft({
        cells: [
          // Lue en premier (haut-gauche) : sa famille devient celle de la carte.
          cell(0, 0, { familyId: "flora", powerIds: [POISON_POWER.id] }),
          cell(1, 0, { familyId: "flora" }),
          cell(0, 1),
          cell(1, 1, {
            essenceId: "mushroom-sprout",
            powerIds: [HEAL_POWER.id],
          }),
        ],
      }),
    );

    expect(card.familyId).toBe("flora");
    expect(card.pattern?.cells).toEqual([
      { x: 0, y: 0, behaviors: [POISON_POWER.behavior] },
      { x: 1, y: 0 },
      { x: 0, y: 1, essenceId: "mushroom" },
      {
        x: 1,
        y: 1,
        essenceId: "mushroom-sprout",
        behaviors: [HEAL_POWER.behavior],
      },
    ]);
    // Les pouvoirs restent sur leurs cases : la carte ne porte que sa portée.
    expect(card.behaviors).toEqual([
      seedRangeBehavior(DEFAULT_CARD_SEED_RANGE_VALUE),
    ]);
    // Le motif marque les cases à pouvoir ; le texte en donne la légende.
    expect(card.patternAnnotations).toEqual([
      { x: 0, y: 0, label: POISON_POWER.glyph },
      { x: 1, y: 1, label: HEAL_POWER.glyph },
    ]);
    for (const { glyph, label } of [POISON_POWER, HEAL_POWER]) {
      expect(card.rulesText).toContain(`${glyph} = ${label}`);
    }
    expect(countCardPowers(card.behaviors, card.pattern?.cells)).toBe(2);
  });
});
