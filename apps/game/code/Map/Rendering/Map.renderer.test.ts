import type { Container, Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import { pathBounds } from "@/client/code/Core/Display/MapDisplay";
import type { CellVisualState } from "@/client/code/Map/Types/Render.type";
import { growthInset } from "./GrowthSize";
import { MapRenderer } from "./Map.renderer";

const CELL_SIZE = 16;
const WIDTH = 6;
const HEIGHT = 5;

function cell(overrides: Partial<CellVisualState> = {}): CellVisualState {
  return {
    x: 2,
    y: 3,
    alive: true,
    fillColor: 0x00ff88,
    coreColor: null,
    lifeRatio: 1,
    growthRatio: 1,
    nextGrowthRatio: 1,
    kind: "plant",
    essenceColor: 0x00ff88,
    familyId: null,
    teamColor: null,
    behaviorDisplays: [],
    ...overrides,
  };
}

function render(kind: "square" | "hex", cells: CellVisualState[]) {
  const display = createMapDisplay(kind, CELL_SIZE);
  const view = new MapRenderer(display);
  view.applyUpdate({
    kind: "full",
    snapshot: {
      revision: 1,
      gridWidth: WIDTH,
      gridHeight: HEIGHT,
      cellSize: CELL_SIZE,
      livingCells: cells,
    },
  });
  const [background, living] = view.children as [Graphics, Container];
  return { display, view, background, living };
}

describe.each(["square", "hex"] as const)("MapRenderer, %s cells", (kind) => {
  it("lays the empty cells over the whole map", () => {
    const { display, background, view } = render(kind, []);

    const extent = display.mapSize({ width: WIDTH, height: HEIGHT });
    // Le trait du quadrillage, large d'un pixel, dépasse à peine des cases.
    const bounds = background.getLocalBounds();
    for (const [edge, limit] of [
      [-bounds.x, 0],
      [-bounds.y, 0],
      [bounds.x + bounds.width, extent.width],
      [bounds.y + bounds.height, extent.height],
    ] as const) {
      expect(edge).toBeGreaterThanOrEqual(limit);
      expect(edge).toBeLessThan(limit + 1);
    }
    view.destroyGrid();
  });

  it("draws an adult cell over its whole tile", () => {
    const { display, living, view } = render(kind, [cell()]);

    const expected = pathBounds(display.cellOutline(2, 3));
    const bounds = living.getLocalBounds();
    expect(bounds.x).toBeCloseTo(expected.x);
    expect(bounds.y).toBeCloseTo(expected.y);
    expect(bounds.width).toBeCloseTo(expected.width);
    expect(bounds.height).toBeCloseTo(expected.height);
    view.destroyGrid();
  });

  it("draws a growing cell smaller, centred in its tile, whatever its life", () => {
    const growthRatio = 0.5;
    const { display, living, view } = render(kind, [
      cell({ growthRatio, lifeRatio: 0.4, coreColor: 0x8b4513 }),
    ]);

    const inset = growthInset(CELL_SIZE, growthRatio);
    const expected = pathBounds(display.cellOutline(2, 3, inset));
    const bounds = living.getLocalBounds();
    expect(inset).toBeGreaterThan(0);
    expect(bounds.x).toBeCloseTo(expected.x);
    expect(bounds.y).toBeCloseTo(expected.y);
    expect(bounds.width).toBeCloseTo(CELL_SIZE - inset * 2);
    expect(bounds.height).toBeCloseTo(expected.height);
    view.destroyGrid();
  });

  it("erases a cell that died", () => {
    const { living, view } = render(kind, [cell()]);

    view.applyUpdate({
      kind: "delta",
      delta: { revision: 2, changedCells: [cell({ alive: false })] },
    });

    expect(living.getLocalBounds().width).toBe(0);
    view.destroyGrid();
  });
});
