import { describe, expect, it } from "vitest";
import { createMapDisplay } from "./createMapDisplay";
import { squareDisplay } from "./squareDisplay";
import { describeMapDisplayContract } from "./Testing/mapDisplayContract";

describeMapDisplayContract("affichage carré", squareDisplay);

describe("affichage carré", () => {
  const display = squareDisplay(16);

  it("is the display of a square map", () => {
    expect(createMapDisplay("square", 16).kind).toBe("square");
    expect(display.pitch).toEqual({ x: 16, y: 16 });
  });

  it("puts the cell (x, y) in the square whose corner is at (x, y) cell sizes", () => {
    expect(display.cellCenter(2, 3)).toEqual({ x: 40, y: 56 });
    expect(display.cellOutline(2, 3)).toEqual([32, 48, 48, 48, 48, 64, 32, 64]);
    expect(display.cellOutline(2, 3, 5)).toEqual([
      37, 53, 43, 53, 43, 59, 37, 59,
    ]);
  });

  it("gives a cell its top and left sides, not its bottom and right ones", () => {
    expect(display.cellAt(32, 48)).toEqual({ x: 2, y: 3 });
    expect(display.cellAt(47.9, 63.9)).toEqual({ x: 2, y: 3 });
    expect(display.cellAt(48, 64)).toEqual({ x: 3, y: 4 });
    expect(display.cellAt(-0.1, 0)).toEqual({ x: -1, y: 0 });
  });

  it("moves by whole cell sizes along the columns and the rows", () => {
    expect(display.offsetVector({ x: 2, y: -1 })).toEqual({ x: 32, y: -16 });
  });

  it("fills the map with one rectangle and rules it with one line per column and per row", () => {
    const bounds = { width: 4, height: 3 };
    expect(display.mapSize(bounds)).toEqual({ width: 64, height: 48 });
    expect(display.mapFill(bounds)).toEqual([[0, 0, 64, 0, 64, 48, 0, 48]]);
    expect(display.gridLines(bounds)).toEqual([
      [0, 0, 0, 48],
      [16, 0, 16, 48],
      [32, 0, 32, 48],
      [48, 0, 48, 48],
      [64, 0, 64, 48],
      [0, 0, 64, 0],
      [0, 16, 64, 16],
      [0, 32, 64, 32],
      [0, 48, 64, 48],
    ]);
  });

  it("points up when a cell is not turned, then right, down and left", () => {
    expect([0, 90, 180, 270].map((r) => display.forwardVector(r))).toEqual([
      { x: 0, y: -1 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
    ]);
  });
});
