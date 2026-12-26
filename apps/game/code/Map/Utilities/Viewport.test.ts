import { describe, expect, it } from "vitest";
import { GridState } from "../Resources/Grid.resource";
import { screenToGrid } from "./Viewport";

describe("screenToGrid", () => {
  const grid = { width: 4, height: 3 };

  it("maps screen pixels to cells through the viewport origin", () => {
    const viewport = { cellSize: 16, scale: 1, originX: 5, originY: 7 };

    expect(screenToGrid(viewport, grid, 5, 7)).toEqual({ x: 0, y: 0 });
    expect(screenToGrid(viewport, grid, 20.9, 22.9)).toEqual({ x: 0, y: 0 });
    expect(screenToGrid(viewport, grid, 21, 23)).toEqual({ x: 1, y: 1 });
    expect(
      screenToGrid(viewport, grid, 5 + 4 * 16 - 1, 7 + 3 * 16 - 1),
    ).toEqual({ x: 3, y: 2 });
  });

  it("accounts for the viewport scale", () => {
    const viewport = { cellSize: 16, scale: 2, originX: 5, originY: 7 };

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
    const viewport = { cellSize: 16, scale: 1, originX: 5, originY: 7 };

    expect(screenToGrid(viewport, grid, 4, 7)).toBeNull();
    expect(screenToGrid(viewport, grid, 5, 6)).toBeNull();
    expect(screenToGrid(viewport, grid, 5 + 4 * 16, 7)).toBeNull();
    expect(screenToGrid(viewport, grid, 5, 7 + 3 * 16)).toBeNull();
  });

  it("reads the size of the map from its grid", () => {
    expect(
      screenToGrid(
        { cellSize: 10, scale: 1, originX: 0, originY: 0 },
        new GridState(12, 10),
        12 * 10 - 1,
        10 * 10 - 1,
      ),
    ).toEqual({ x: 11, y: 9 });
  });
});
