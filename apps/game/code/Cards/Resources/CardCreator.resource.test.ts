import { describe, expect, it } from "vitest";
import { CARD_COST } from "@/shared/cards/CardCost";
import { CUSTOM_CARD_GRID_SIZE } from "@/shared/cards/CustomCard";
import { createEssenceCatalog } from "../../Plants/main";
import { presentCardCreator } from "../Rendering/utils/presentCardCreator.dto";
import { CardCatalog } from "./CardCatalog.resource";
import { CardCreator } from "./CardCreator.resource";

function openCreator(): CardCreator {
  const creator = new CardCreator();
  creator.open();
  return creator;
}

describe("CardCreator", () => {
  it("opens on a blank card that costs nothing", () => {
    const creator = new CardCreator();
    expect(creator.isOpen).toBe(false);

    creator.open();
    expect(creator.isOpen).toBe(true);
    expect(creator.selectedFamilyId).toBeNull();
    expect(creator.cells).toEqual([]);
    expect(creator.cost).toBe(0);
    expect(creator.issues).toEqual(["missing-family", "no-cell"]);
  });

  it("fills an empty cell on click and empties it on a second click", () => {
    const creator = openCreator();
    creator.selectFamily("mushroom");

    creator.toggleCell(1, 2);
    creator.toggleCell(3, 0);
    expect(creator.cells).toEqual([
      { x: 1, y: 2 },
      { x: 3, y: 0 },
    ]);
    expect(creator.cost).toBe(2 * CARD_COST.cell);
    expect(creator.issues).toEqual([]);

    creator.toggleCell(1, 2);
    expect(creator.cells).toEqual([{ x: 3, y: 0 }]);
    expect(creator.cost).toBe(CARD_COST.cell);
  });

  it("gives new cells the selected essence, charged once for the card", () => {
    const creator = openCreator();
    creator.selectFamily("mushroom");
    creator.toggleCell(0, 0);

    creator.selectEssence("mushroom-sprout");
    creator.toggleCell(1, 0);
    creator.toggleCell(2, 0);
    expect(creator.cells).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0, essenceId: "mushroom-sprout" },
      { x: 2, y: 0, essenceId: "mushroom-sprout" },
    ]);
    expect(creator.cost).toBe(3 * CARD_COST.cell + CARD_COST.assignedEssence);

    // Sans case qui la porte, l'essence n'est plus payée.
    creator.toggleCell(1, 0);
    creator.toggleCell(2, 0);
    expect(creator.cost).toBe(CARD_COST.cell);

    creator.selectEssence(null);
    creator.toggleCell(3, 3);
    expect(creator.cells).toEqual([
      { x: 0, y: 0 },
      { x: 3, y: 3 },
    ]);
  });

  it("keeps the cells but drops their assigned essences when the family changes", () => {
    const creator = openCreator();
    creator.selectFamily("mushroom");
    creator.selectEssence("mushroom-sprout");
    creator.toggleCell(1, 1);

    creator.selectFamily("tree");
    expect(creator.selectedFamilyId).toBe("tree");
    expect(creator.selectedEssenceId).toBeNull();
    expect(creator.cells).toEqual([{ x: 1, y: 1 }]);
    expect(creator.cost).toBe(CARD_COST.cell);
  });

  it("ignores cells outside the grid and any gesture while closed", () => {
    const creator = new CardCreator();
    creator.selectFamily("mushroom");
    creator.toggleCell(0, 0);
    expect(creator.selectedFamilyId).toBeNull();
    expect(creator.revision).toBe(0);

    creator.open();
    creator.toggleCell(CUSTOM_CARD_GRID_SIZE, 0);
    creator.toggleCell(0, -1);
    creator.toggleCell(0.5, 0);
    expect(creator.cells).toEqual([]);
  });

  it("starts again from a blank card each time it opens", () => {
    const creator = openCreator();
    creator.selectFamily("flora");
    creator.toggleCell(0, 0);
    creator.close();
    expect(creator.isOpen).toBe(false);

    creator.open();
    expect(creator.selectedFamilyId).toBeNull();
    expect(creator.cells).toEqual([]);
  });

  it("changes revision only when something visible changes", () => {
    const creator = openCreator();
    const revision = creator.revision;

    creator.open();
    creator.selectEssence(null);
    expect(creator.revision).toBe(revision);

    creator.selectFamily("mushroom");
    creator.selectFamily("mushroom");
    expect(creator.revision).toBe(revision + 1);
    creator.toggleCell(0, 0);
    expect(creator.revision).toBe(revision + 2);
    creator.close();
    creator.close();
    expect(creator.revision).toBe(revision + 3);
  });
});

describe("presentCardCreator", () => {
  const catalog = new CardCatalog(createEssenceCatalog());

  it("offers every family, and no essence before one is picked", () => {
    const view = presentCardCreator(openCreator(), catalog);

    expect(view.families.map(({ id, active }) => [id, active])).toEqual([
      ["mushroom", false],
      ["flora", false],
      ["tree", false],
    ]);
    expect(view.essences).toEqual([]);
    expect(view.gridSize).toBe(CUSTOM_CARD_GRID_SIZE);
    expect(view).toMatchObject({
      cost: 0,
      maximumCost: CARD_COST.maximum,
      hint: "Pick a family",
      canCreate: false,
    });
  });

  it("offers the family essence for free and its assignable essences at their cost", () => {
    const creator = openCreator();
    creator.selectFamily("mushroom");
    creator.selectEssence("mushroom-sprout");
    creator.toggleCell(2, 1);
    const mushroom = catalog.getFamily("mushroom")!;

    const view = presentCardCreator(creator, catalog);
    expect(view.essences).toEqual([
      {
        id: null,
        label: "Mushroom",
        color: mushroom.essence.color,
        active: false,
        cost: 0,
      },
      {
        id: "mushroom-sprout",
        label: "Mushroom sprout",
        color: mushroom.assignableEssences[0]!.color,
        active: true,
        cost: CARD_COST.assignedEssence,
      },
    ]);
    expect(view.cells).toEqual([
      { x: 2, y: 1, color: mushroom.essence.color, assigned: true },
    ]);
    expect(view).toMatchObject({
      cost: CARD_COST.cell + CARD_COST.assignedEssence,
      hint: "",
      canCreate: true,
    });

    // Une famille sans essence assignable ne propose que la sienne.
    creator.selectFamily("tree");
    expect(
      presentCardCreator(creator, catalog).essences.map(({ id }) => id),
    ).toEqual([null]);
  });

  it("asks for a cell once the family is picked", () => {
    const creator = openCreator();
    creator.selectFamily("flora");

    expect(presentCardCreator(creator, catalog)).toMatchObject({
      hint: "Place at least one cell",
      canCreate: false,
    });
  });
});
