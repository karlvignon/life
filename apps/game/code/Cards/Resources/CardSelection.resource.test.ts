import { describe, expect, it, vi } from "vitest";
import { squareGrid } from "@/shared/content/map/squareGrid";
import { CARD_DEFINITIONS } from "@/shared/content/cards/Card.catalog";
import {
  declaredSeedRange,
  seedRangeBehavior,
} from "@/shared/content/cards/SeedRange";
import { createEssenceCatalog } from "../../Plants/main";
import { CardCatalog } from "./CardCatalog.resource";
import { CardSelection } from "./CardSelection.resource";

// Un test de règles : ses propres cartes et son propre barème.
vi.mock(
  "@/shared/content/cards/CardCostTable",
  () => import("@/shared/content/Testing/ruleCardCosts"),
);
vi.mock("@/shared/content/cards/Card.catalog", async (original) =>
  (await import("@/shared/content/Testing/ruleCards")).withRuleCards(
    await original(),
  ),
);

function positions(cells: ReadonlyArray<{ x: number; y: number }> = []) {
  return cells.map(({ x, y }) => ({ x, y }));
}

function setup() {
  const catalog = new CardCatalog(createEssenceCatalog());
  const mushroom = catalog.getFamily("mushroom")!;
  const tree = catalog.getFamily("tree")!;
  return {
    selection: new CardSelection(
      mushroom,
      squareGrid({ width: 20, height: 20 }),
    ),
    mushroom,
    tree,
    line: catalog.getCard("mushroom:horizontal-line")!,
    start: catalog.getCard("mushroom:start")!,
    sprout: catalog.getCard("mushroom:mushroom-sprout")!,
    treeStart: catalog.getCard("tree:start")!,
  };
}

describe("CardSelection", () => {
  it("starts on the initial family without any card", () => {
    const { mushroom, selection } = setup();

    expect(selection.getSelectedFamily()).toBe(mushroom);
    expect(selection.getSelectedCardId()).toBeNull();
    expect(selection.getPlacementPreview()).toBeNull();
    expect(selection.revision).toBe(0);
  });

  it("selects a card of the current family, and deselects it on a second toggle", () => {
    const { line, selection } = setup();

    selection.toggleSelectedCard(line);
    expect(selection.getSelectedCardId()).toBe("mushroom:horizontal-line");
    expect(selection.revision).toBe(1);

    selection.toggleSelectedCard(line);
    expect(selection.getSelectedCardId()).toBeNull();
    expect(selection.revision).toBe(2);
  });

  it("ignores a card from another family", () => {
    const { selection, treeStart } = setup();

    selection.toggleSelectedCard(treeStart);

    expect(selection.getSelectedCardId()).toBeNull();
    expect(selection.revision).toBe(0);
  });

  it("drops the selected card when the family changes", () => {
    const { mushroom, selection, start, tree } = setup();
    selection.toggleSelectedCard(start);

    selection.setSelectedFamily(tree);
    expect(selection.getSelectedFamily()).toBe(tree);
    expect(selection.getSelectedCardId()).toBeNull();

    const revision = selection.revision;
    selection.setSelectedFamily(tree);
    expect(selection.revision).toBe(revision);

    selection.setSelectedFamily(mushroom);
    expect(selection.revision).toBe(revision + 1);
  });

  it("positions the preview on the targeted cell", () => {
    const { line, selection } = setup();

    selection.setPreviewOrigin({ x: 4, y: 2 });
    expect(selection.getPlacementPreview()).toBeNull();

    selection.toggleSelectedCard(line);
    expect(selection.getPlacementPreview()).toBeNull();

    selection.setPreviewOrigin({ x: 4, y: 2 });
    expect(positions(selection.getPlacementPreview()?.cells)).toEqual([
      { x: 4, y: 2 },
      { x: 5, y: 2 },
      { x: 6, y: 2 },
    ]);

    selection.setPreviewOrigin(null);
    expect(selection.getPlacementPreview()).toBeNull();
  });

  it("rotates the selected pattern clockwise by quarter turns", () => {
    const { line, selection } = setup();
    selection.toggleSelectedCard(line);
    selection.setPreviewOrigin({ x: 4, y: 2 });

    selection.rotatePlacementClockwise();
    expect(selection.getPlacementRotation()).toBe(90);
    expect(selection.getPlacementPreview()?.rotation).toBe(90);
    expect(selection.getPlacementPreview()?.bounds).toEqual({
      width: 1,
      height: 3,
    });
    expect(positions(selection.getPlacementPreview()?.cells)).toEqual([
      { x: 4, y: 2 },
      { x: 4, y: 3 },
      { x: 4, y: 4 },
    ]);

    selection.rotatePlacementClockwise();
    selection.rotatePlacementClockwise();
    selection.rotatePlacementClockwise();
    expect(selection.getPlacementRotation()).toBe(0);
    expect(selection.revision).toBe(5);
  });

  it("does not rotate without a card and resets rotation with a new card", () => {
    const { line, selection, start } = setup();

    selection.rotatePlacementClockwise();
    expect(selection.getPlacementRotation()).toBe(0);
    expect(selection.revision).toBe(0);

    selection.toggleSelectedCard(line);
    selection.rotatePlacementClockwise();
    selection.toggleSelectedCard(start);
    expect(selection.getPlacementRotation()).toBe(0);
    selection.setPreviewOrigin({ x: 0, y: 0 });
    expect(selection.getPlacementPreview()?.rotation).toBe(0);
  });

  it("carries the card behaviors onto the placement preview", () => {
    const { selection, start } = setup();
    selection.toggleSelectedCard(start);
    selection.setPreviewOrigin({ x: 0, y: 0 });

    const declared = CARD_DEFINITIONS.find(({ id }) => id === start.id)!;
    expect(selection.getPlacementPreview()?.behaviors).toEqual([
      {
        behaviorId: seedRangeBehavior(declaredSeedRange(declared.behaviors)!)
          .id,
        inheritanceRemaining: -1,
      },
      { behaviorId: "blind-seeding", inheritanceRemaining: 0 },
    ]);
  });

  it("carries the essence of each pattern cell onto the placement preview", () => {
    const { selection, sprout, start } = setup();
    const essenceIds = () =>
      selection.getPlacementPreview()?.cells.map(({ essence }) => essence.id);

    selection.toggleSelectedCard(start);
    selection.setPreviewOrigin({ x: 0, y: 0 });
    expect(essenceIds()).toEqual(["mushroom"]);

    selection.toggleSelectedCard(sprout);
    selection.setPreviewOrigin({ x: 0, y: 0 });
    selection.rotatePlacementClockwise();
    expect(essenceIds()).toEqual(["mushroom-sprout", "mushroom-sprout"]);
  });
});
