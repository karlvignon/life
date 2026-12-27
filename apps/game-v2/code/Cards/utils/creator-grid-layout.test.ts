import { describe, expect, it } from "vitest";
import type { CardCreatorCellView } from "@/client/code/Cards/Utilities/presentCardCreator";
import { CUSTOM_CARD_GRID_SIZE } from "@/shared/content/cards/CustomCard";
import { layoutCreatorGrid } from "./creator-grid-layout";

const CELL: CardCreatorCellView = {
  x: 2,
  y: 1,
  color: 0x33aa55,
  assigned: false,
  powerGlyphs: "",
  powers: [],
};

function bounds(points: string) {
  const coordinates = points
    .split(" ")
    .map((point) => point.split(",").map(Number));
  const xs = coordinates.map(([x]) => x!);
  const ys = coordinates.map(([, y]) => y!);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

describe.each(["square", "hex"] as const)("layoutCreatorGrid (%s)", (kind) => {
  const size = CUSTOM_CARD_GRID_SIZE;

  it("lays out every cell of the grid, row by row", () => {
    const { tiles } = layoutCreatorGrid(kind, size, []);

    expect(tiles).toHaveLength(size * size);
    expect(tiles.slice(0, size).map(({ x, y }) => ({ x, y }))).toEqual(
      Array.from({ length: size }, (_, x) => ({ x, y: 0 })),
    );
    expect(tiles.every(({ cell }) => cell === null)).toBe(true);
  });

  it("puts each placed cell on its own tile", () => {
    const { tiles } = layoutCreatorGrid(kind, size, [CELL]);

    const filled = tiles.filter(({ cell }) => cell !== null);
    expect(filled).toHaveLength(1);
    expect(filled[0]).toMatchObject({ x: CELL.x, y: CELL.y, cell: CELL });
  });

  it("gives each tile the outline of the grid, around its centre", () => {
    const { tiles } = layoutCreatorGrid(kind, size, []);

    for (const tile of tiles) {
      const outline = bounds(tile.points);
      expect(tile.points.split(" ")).toHaveLength(kind === "square" ? 4 : 6);
      expect((outline.left + outline.right) / 2).toBeCloseTo(tile.centerX);
      expect((outline.top + outline.bottom) / 2).toBeCloseTo(tile.centerY);
    }
  });

  it("frames the whole grid", () => {
    const { tiles, viewBox } = layoutCreatorGrid(kind, size, []);

    for (const tile of tiles) {
      const outline = bounds(tile.points);
      expect(outline.left).toBeGreaterThanOrEqual(viewBox.x);
      expect(outline.right).toBeLessThanOrEqual(viewBox.x + viewBox.width);
      expect(outline.top).toBeGreaterThanOrEqual(viewBox.y);
      expect(outline.bottom).toBeLessThanOrEqual(viewBox.y + viewBox.height);
    }
  });

  it("keeps two tiles from overlapping", () => {
    const { tiles } = layoutCreatorGrid(kind, size, []);
    const centres = new Set(
      tiles.map(({ centerX, centerY }) => `${centerX}:${centerY}`),
    );

    expect(centres.size).toBe(tiles.length);
  });
});
