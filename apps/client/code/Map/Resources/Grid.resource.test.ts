import { describe, expect, it } from "vitest";
import { World } from "../../Core/ECS/World";
import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import { GridState } from "./Grid.resource";
import { installMapResources } from "./installMapResources";
import { MapCameraResource } from "./MapCamera.resource";
import { MapViewportResource } from "./MapViewport.resource";

describe("GridState", () => {
  it("is a grid of square cells unless told otherwise", () => {
    const grid = new GridState(6, 4);

    expect(grid.geometry).toMatchObject({
      kind: "square",
      width: 6,
      height: 4,
    });
    expect(grid.geometry.neighborOffsets).toHaveLength(8);
  });

  it("is the grid of the kind of cells it is given", () => {
    const grid = new GridState(6, 4, "hex");

    expect(grid.geometry).toMatchObject({ kind: "hex", width: 6, height: 4 });
    expect(grid.geometry.neighborOffsets).toHaveLength(6);
    expect(grid.contains(5, 3)).toBe(true);
    expect(grid.contains(6, 3)).toBe(false);
  });

  it("refuses dimensions that are not whole and positive", () => {
    expect(() => new GridState(-1, 4)).toThrow(RangeError);
    expect(() => new GridState(4, 1.5, "hex")).toThrow(RangeError);
  });
});

describe("installMapResources", () => {
  it.each(["square", "hex"] as const)(
    "gives a %s map the display of its cells, and a camera on its centre",
    (kind) => {
      const world = new World();

      installMapResources(world, 20, 10, 16, kind);

      const { display, cellSize } = world.resources.get(MapViewportResource);
      const camera = world.resources.get(MapCameraResource);
      const extent = display.mapSize({ width: 20, height: 10 });
      expect(world.resources.get(CellGridResource).geometry.kind).toBe(kind);
      expect(display.kind).toBe(kind);
      expect(display.cellSize).toBe(16);
      expect(cellSize).toBe(16);
      expect(camera.centerX * display.pitch.x).toBeCloseTo(extent.width / 2);
      expect(camera.centerY * display.pitch.y).toBeCloseTo(extent.height / 2);
    },
  );

  it("starts a square map where it always did: on its middle cell", () => {
    const world = new World();

    installMapResources(world, 20, 10);

    expect(world.resources.get(MapCameraResource)).toEqual({
      centerX: 10,
      centerY: 5,
      zoom: 1,
    });
    expect(world.resources.get(MapViewportResource).display.kind).toBe(
      "square",
    );
  });
});
