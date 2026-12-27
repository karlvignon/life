import { describe, expect, it } from "vitest";
import { POISON_POWER, SPORE_POWER } from "./CardPower";
import { cardSignature } from "./CardSignature";
import type { CustomCardCellDraft } from "./CustomCard";

const LINE: CustomCardCellDraft[] = [
  { x: 1, y: 1, familyId: "flora", powerIds: [POISON_POWER.id] },
  { x: 2, y: 1, familyId: "mushroom", essenceId: "mushroom-sprout-2" },
  { x: 3, y: 1, familyId: "tree" },
];

describe("cardSignature", () => {
  it("is the same for the same cells, whatever their order or their place in the grid", () => {
    const moved = LINE.map((cell) => ({ ...cell, x: cell.x - 1, y: 3 }));

    expect(cardSignature(moved)).toBe(cardSignature(LINE));
    expect(cardSignature([...LINE].reverse())).toBe(cardSignature(LINE));
  });

  it("does not tell the family essence from no essence, nor the order of the powers", () => {
    const [flora, sprout, tree] = LINE as [
      CustomCardCellDraft,
      CustomCardCellDraft,
      CustomCardCellDraft,
    ];
    const powers = [SPORE_POWER.id, POISON_POWER.id];

    expect(cardSignature([flora, sprout, { ...tree, essenceId: "tree" }])).toBe(
      cardSignature(LINE),
    );
    expect(cardSignature([{ ...tree, powerIds: [] }])).toBe(
      cardSignature([tree]),
    );
    expect(cardSignature([{ ...flora, powerIds: powers }])).toBe(
      cardSignature([{ ...flora, powerIds: [...powers].reverse() }]),
    );
  });

  it("changes with the pattern, a family, an essence or a power", () => {
    const [flora, sprout, tree] = LINE as [
      CustomCardCellDraft,
      CustomCardCellDraft,
      CustomCardCellDraft,
    ];
    const others: CustomCardCellDraft[][] = [
      // Tournée d'un quart de tour : une autre carte.
      LINE.map(({ x, y, ...cell }) => ({ ...cell, x: y, y: x })),
      [flora, sprout],
      [flora, sprout, { ...tree, x: 4 }],
      [flora, sprout, { ...tree, familyId: "flora" }],
      [flora, { x: 2, y: 1, familyId: "mushroom" }, tree],
      [{ ...flora, powerIds: [] }, sprout, tree],
      [{ ...flora, powerIds: [SPORE_POWER.id] }, sprout, tree],
    ];

    const signatures = [LINE, ...others].map(cardSignature);
    expect(new Set(signatures).size).toBe(signatures.length);
  });
});
