import { describe, expect, it } from "vitest";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import { pathBounds } from "@/client/code/Core/Display/MapDisplay";
import { SeedRangeRenderer } from "./SeedRange.renderer";

const CELL_SIZE = 16;

describe("SeedRangeRenderer", () => {
  it("covers exactly the tiles in range", () => {
    const view = new SeedRangeRenderer(createMapDisplay("square", CELL_SIZE));
    view.sync({ freeCells: [{ x: 2, y: 3 }], occupiedCells: [] });

    const { minX, minY, maxX, maxY } = view.getLocalBounds();
    expect([minX, minY]).toEqual([2 * CELL_SIZE, 3 * CELL_SIZE]);
    expect([maxX, maxY]).toEqual([3 * CELL_SIZE, 4 * CELL_SIZE]);
  });

  it("covers the hexagon of each tile in range on a map of hexagonal cells", () => {
    const display = createMapDisplay("hex", CELL_SIZE);
    const view = new SeedRangeRenderer(display);
    view.sync({
      freeCells: [
        { x: 2, y: 3 },
        { x: 3, y: 4 },
      ],
      occupiedCells: [],
    });

    const expected = pathBounds(
      display.cellOutline(2, 3),
      display.cellOutline(3, 4),
    );
    const bounds = view.getLocalBounds();
    expect(bounds.x).toBeCloseTo(expected.x);
    expect(bounds.y).toBeCloseTo(expected.y);
    expect(bounds.width).toBeCloseTo(expected.width);
    expect(bounds.height).toBeCloseTo(expected.height);
  });

  it("forgets the tiles that left the range", () => {
    const view = new SeedRangeRenderer(createMapDisplay("square", CELL_SIZE));
    view.sync({ freeCells: [{ x: 2, y: 3 }], occupiedCells: [] });
    view.sync({ freeCells: [], occupiedCells: [] });

    expect(view.getLocalBounds().width).toBe(0);
  });
});
