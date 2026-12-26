import { describe, expect, it } from "vitest";
import { SeedRangeRenderer } from "./SeedRange.renderer";

const CELL_SIZE = 16;

describe("SeedRangeRenderer", () => {
  it("covers exactly the tiles in range", () => {
    const view = new SeedRangeRenderer(CELL_SIZE);
    view.sync({ freeCells: [{ x: 2, y: 3 }] });

    const { minX, minY, maxX, maxY } = view.getLocalBounds();
    expect([minX, minY]).toEqual([2 * CELL_SIZE, 3 * CELL_SIZE]);
    expect([maxX, maxY]).toEqual([3 * CELL_SIZE, 4 * CELL_SIZE]);
  });

  it("forgets the tiles that left the range", () => {
    const view = new SeedRangeRenderer(CELL_SIZE);
    view.sync({ freeCells: [{ x: 2, y: 3 }] });
    view.sync({ freeCells: [] });

    expect(view.getLocalBounds().width).toBe(0);
  });
});
