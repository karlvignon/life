import { describe, expect, it } from "vitest";
import { createMapDisplay } from "../../Core/Display/createMapDisplay";
import type { MapViewport } from "../Resources/MapViewport.resource";
import { GridState } from "../Resources/Grid.resource";
import { screenToGrid } from "./Viewport";

/** Repère d'une carte de cases carrées, sauf mention contraire. */
function viewportOf(
  placement: Pick<MapViewport, "cellSize" | "scale" | "originX" | "originY">,
  kind: "square" | "hex" = "square",
): MapViewport {
  return {
    ...placement,
    display: createMapDisplay(kind, placement.cellSize),
  };
}

describe("screenToGrid", () => {
  const grid = { width: 4, height: 3 };

  it("maps screen pixels to cells through the viewport origin", () => {
    const viewport = viewportOf({
      cellSize: 16,
      scale: 1,
      originX: 5,
      originY: 7,
    });

    expect(screenToGrid(viewport, grid, 5, 7)).toEqual({ x: 0, y: 0 });
    expect(screenToGrid(viewport, grid, 20.9, 22.9)).toEqual({ x: 0, y: 0 });
    expect(screenToGrid(viewport, grid, 21, 23)).toEqual({ x: 1, y: 1 });
    expect(
      screenToGrid(viewport, grid, 5 + 4 * 16 - 1, 7 + 3 * 16 - 1),
    ).toEqual({ x: 3, y: 2 });
  });

  it("accounts for the viewport scale", () => {
    const viewport = viewportOf({
      cellSize: 16,
      scale: 2,
      originX: 5,
      originY: 7,
    });

    expect(screenToGrid(viewport, grid, 5 + 31, 7 + 31)).toEqual({
      x: 0,
      y: 0,
    });
    expect(screenToGrid(viewport, grid, 5 + 32, 7 + 64)).toEqual({
      x: 1,
      y: 2,
    });
    expect(screenToGrid(viewport, grid, 5 + 4 * 32, 7)).toBeNull();
  });

  it("returns null outside the grid", () => {
    const viewport = viewportOf({
      cellSize: 16,
      scale: 1,
      originX: 5,
      originY: 7,
    });

    expect(screenToGrid(viewport, grid, 4, 7)).toBeNull();
    expect(screenToGrid(viewport, grid, 5, 6)).toBeNull();
    expect(screenToGrid(viewport, grid, 5 + 4 * 16, 7)).toBeNull();
    expect(screenToGrid(viewport, grid, 5, 7 + 3 * 16)).toBeNull();
  });

  it("reads the size of the map from its grid", () => {
    expect(
      screenToGrid(
        viewportOf({ cellSize: 10, scale: 1, originX: 0, originY: 0 }),
        new GridState(12, 10),
        12 * 10 - 1,
        10 * 10 - 1,
      ),
    ).toEqual({ x: 11, y: 9 });
  });

  it("finds the hexagon under the pointer on a map of hexagonal cells", () => {
    const viewport = viewportOf(
      { cellSize: 16, scale: 2, originX: 5, originY: 7 },
      "hex",
    );
    const hexGrid = new GridState(4, 3, "hex");
    const screenOf = (x: number, y: number) => {
      const center = viewport.display.cellCenter(x, y);
      return [5 + center.x * 2, 7 + center.y * 2] as const;
    };

    for (let y = 0; y < hexGrid.height; y++) {
      for (let x = 0; x < hexGrid.width; x++) {
        expect(screenToGrid(viewport, hexGrid, ...screenOf(x, y))).toEqual({
          x,
          y,
        });
      }
    }
    // Le coin haut-gauche de l'écran de la carte est hors de la première
    // case : sa pointe ne le couvre pas.
    expect(screenToGrid(viewport, hexGrid, 5, 7)).toBeNull();
    // Une demi-case à droite de la dernière colonne : dans la carte sur une
    // ligne impaire (décalée), dehors sur une ligne paire.
    const [oddX, oddY] = screenOf(3, 1);
    expect(screenToGrid(viewport, hexGrid, oddX + 14, oddY)).toEqual({
      x: 3,
      y: 1,
    });
    const [evenX, evenY] = screenOf(3, 0);
    expect(screenToGrid(viewport, hexGrid, evenX + 18, evenY)).toBeNull();
  });
});
