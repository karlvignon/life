import type { Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import type { PlacementPreview } from "@/client/code/Cards/Utilities/CardPlacement";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import { pathBounds } from "@/client/code/Core/Display/MapDisplay";
import { PlacementPreviewRenderer } from "./PlacementPreview.renderer";

const CELL_SIZE = 16;

function previewOf(
  cells: ReadonlyArray<{ x: number; y: number }>,
  rotation = 0,
): PlacementPreview {
  return {
    origin: cells[0]!,
    rotation,
    bounds: { width: 1, height: 1 },
    cells: cells.map((cell) => ({
      ...cell,
      essence: { color: 0xfacc15 } as never,
      behaviors: [],
    })),
    behaviors: [],
    graft: null,
  };
}

/** Calques du renderer : les cases, puis la flèche. */
function layersOf(view: PlacementPreviewRenderer) {
  const [cells, arrow] = view.children;
  return { cells: cells!.children as Graphics[], arrow: arrow as Graphics };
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

      const drawn = layersOf(view).cells;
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

  it.each([
    ["square", 0, "up"],
    ["square", 90, "right"],
    ["hex", 0, "up-right"],
    ["hex", 180, "down-left"],
  ] as const)(
    "points its arrow to the cell in front on a %s map turned by %i",
    (kind, rotation, direction) => {
      const view = new PlacementPreviewRenderer();
      const display = createMapDisplay(kind, CELL_SIZE);
      const cell = { x: 4, y: 4 };

      view.syncPreview(previewOf([cell], rotation), display);

      // La flèche est centrée sur la case : sa pointe, plus large que sa
      // queue, tire son cadre du côté où elle pointe.
      const center = display.cellCenter(cell.x, cell.y);
      const bounds = layersOf(view).arrow.getLocalBounds();
      const tipX = bounds.x + bounds.width / 2 - center.x;
      const tipY = bounds.y + bounds.height / 2 - center.y;
      const forward = display.forwardVector(rotation);
      expect(tipX * forward.x + tipY * forward.y).toBeGreaterThanOrEqual(0);
      expect(Math.sign(Math.round(forward.x * 10))).toBe(
        direction.includes("right") ? 1 : direction.includes("left") ? -1 : 0,
      );
      expect(Math.sign(Math.round(forward.y * 10))).toBe(
        direction.includes("up") ? -1 : direction.includes("down") ? 1 : 0,
      );
      view.destroy();
    },
  );
});
