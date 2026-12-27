import { describe, expect, it } from "vitest";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import type { CollectionCard } from "@/shared/content/deck";
import { keptCard } from "./collection.service";

describe("keptCard", () => {
  it("reads a row kept before drawings per grid as a square drawing", () => {
    const row: CustomCardDraft = {
      id: "custom:old",
      label: "Old",
      cells: [
        { x: 0, y: 0, familyId: "flora" },
        { x: 1, y: 0, familyId: "flora", powerIds: ["poison"] },
      ],
    };

    expect(keptCard(row)).toEqual({
      id: row.id,
      label: row.label,
      drawings: { square: row.cells },
    });
  });

  it("reads a row that holds drawings as it is", () => {
    const row: CollectionCard = {
      id: "custom:new",
      label: "New",
      drawings: { hex: [{ x: 0, y: 0, familyId: "tree" }] },
    };

    expect(keptCard(row)).toEqual(row);
  });
});
