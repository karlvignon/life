import type { Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import type { PlacementPreview } from "@/client/code/Cards/Utilities/CardPlacement";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import { pathBounds } from "@/client/code/Core/Display/MapDisplay";
import { PlacementPreviewRenderer } from "./PlacementPreview.renderer";

const CELL_SIZE = 16;

function previewOf(
  cells: ReadonlyArray<{ x: number; y: number }>,
): PlacementPreview {
  return {
    origin: cells[0]!,
    bounds: { width: 1, height: 1 },
    cells: cells.map((cell) => ({
      ...cell,
      essence: { color: 0xfacc15 } as never,
      behaviors: [],
    })),
    behaviors: [],
    graft: null,
    graftRange: 0,
  };
}

/** Les cases dessinées. */
function cellsOf(view: PlacementPreviewRenderer) {
  return view.children[0]!.children as Graphics[];
}

describe("PlacementPreviewRenderer", () => {
  it("is hidden without a preview, and shown with one", () => {
    const view = new PlacementPreviewRenderer();
    const display = createMapDisplay("square", CELL_SIZE);

    view.syncPreview(null, display);
    expect(view.visible).toBe(false);

    view.syncPreview(previewOf([{ x: 2, y: 3 }]), display);
    expect(view.visible).toBe(true);
    view.destroy();
  });

  it.each(["square", "hex"] as const)(
    "draws each cell of the preview over its tile on a %s map",
    (kind) => {
      const view = new PlacementPreviewRenderer();
      const display = createMapDisplay(kind, CELL_SIZE);
      const cells = [
        { x: 2, y: 3 },
        { x: 3, y: 4 },
        { x: 2, y: 5 },
      ];

      view.syncPreview(previewOf(cells), display);

      const drawn = cellsOf(view);
      expect(drawn).toHaveLength(cells.length);
      cells.forEach(({ x, y }, index) => {
        const expected = pathBounds(display.cellOutline(x, y));
        const bounds = drawn[index]!.getBounds();
        expect(bounds.x).toBeCloseTo(expected.x);
        expect(bounds.y).toBeCloseTo(expected.y);
        expect(bounds.width).toBeCloseTo(expected.width);
        expect(bounds.height).toBeCloseTo(expected.height);
      });
      view.destroy();
    },
  );
});
