import { Color, Matrix4, Vector3, type InstancedMesh } from "three";
import { describe, expect, it } from "vitest";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import { GroundRenderer } from "./Ground.renderer";
import {
  SLAB_COLOR,
  SLAB_FLASH_COLOR,
  SLAB_HOVER_COLOR,
  SLAB_HOVER_MIX,
  SLAB_IN_RANGE_COLOR,
} from "./MapPalette";

const GRID = { width: 6, height: 5 };
const CELL_SIZE = 2;
const COUNT = GRID.width * GRID.height;

interface Cell {
  readonly x: number;
  readonly y: number;
}

const indexOf = ({ x, y }: Cell) => y * GRID.width + x;

/** Teinte d'une dalle survolée, à partir de sa teinte au repos. */
function hovered(base: number): Color {
  return new Color(base).lerp(new Color(SLAB_HOVER_COLOR), SLAB_HOVER_MIX);
}

function setup(kind: "square" | "hex") {
  const display = createMapDisplay(kind, CELL_SIZE);
  const ground = new GroundRenderer(display, GRID);
  const mesh = ground.object as InstancedMesh;
  const colorOf = (cell: Cell): Color => {
    const color = new Color();
    mesh.getColorAt(indexOf(cell), color);
    return color;
  };
  const isColor = (actual: Color, expected: Color): boolean =>
    Math.abs(actual.r - expected.r) < 1e-5 &&
    Math.abs(actual.g - expected.g) < 1e-5 &&
    Math.abs(actual.b - expected.b) < 1e-5;
  return {
    display,
    ground,
    mesh,
    colorOf,
    /** Les cases dont la dalle a cette teinte. */
    cellsColored(expected: Color | number): Cell[] {
      const wanted = new Color(expected);
      const cells: Cell[] = [];
      for (let y = 0; y < GRID.height; y++) {
        for (let x = 0; x < GRID.width; x++) {
          if (isColor(colorOf({ x, y }), wanted)) cells.push({ x, y });
        }
      }
      return cells;
    },
    /** Compteur des envois de couleurs à la carte graphique. */
    colorVersion: () => mesh.instanceColor!.version,
  };
}

describe.each(["square", "hex"] as const)(
  "GroundRenderer, on a map of %s cells",
  (kind) => {
    it("lays one slab per cell, on its centre, ranked by cell index", () => {
      const { mesh, display } = setup(kind);
      const matrix = new Matrix4();
      const position = new Vector3();

      expect(mesh.count).toBe(COUNT);
      for (let y = 0; y < GRID.height; y++) {
        for (let x = 0; x < GRID.width; x++) {
          const center = display.cellCenter(x, y);
          mesh.getMatrixAt(indexOf({ x, y }), matrix);
          position.setFromMatrixPosition(matrix);

          expect(position.x).toBeCloseTo(center.x, 5);
          // Le dessus de la dalle reste à la hauteur 0.
          expect(position.y).toBe(0);
          expect(position.z).toBeCloseTo(center.y, 5);
        }
      }
    });

    it("starts with every slab dark: none in range, none hovered", () => {
      const { cellsColored } = setup(kind);

      expect(cellsColored(SLAB_COLOR)).toHaveLength(COUNT);
    });

    it("lights the slabs in seed range, free and occupied alike", () => {
      const { ground, cellsColored } = setup(kind);
      const free = [
        { x: 1, y: 1 },
        { x: 2, y: 1 },
      ];
      const occupied = [{ x: 1, y: 2 }];

      ground.setSeedRange({ freeCells: free, occupiedCells: occupied });

      expect(cellsColored(SLAB_IN_RANGE_COLOR)).toEqual(
        [...free, ...occupied].sort((a, b) => indexOf(a) - indexOf(b)),
      );
      expect(cellsColored(SLAB_COLOR)).toHaveLength(COUNT - 3);
    });

    it("gives their tint back to the slabs that leave the range", () => {
      const { ground, cellsColored } = setup(kind);
      ground.setSeedRange({
        freeCells: [
          { x: 1, y: 1 },
          { x: 2, y: 1 },
        ],
        occupiedCells: [{ x: 1, y: 2 }],
      });

      // (2, 1) reste à portée, les deux autres en sortent, (4, 4) y entre.
      ground.setSeedRange({
        freeCells: [{ x: 4, y: 4 }],
        occupiedCells: [{ x: 2, y: 1 }],
      });

      expect(cellsColored(SLAB_IN_RANGE_COLOR)).toEqual([
        { x: 2, y: 1 },
        { x: 4, y: 4 },
      ]);

      ground.setSeedRange({ freeCells: [], occupiedCells: [] });
      expect(cellsColored(SLAB_COLOR)).toHaveLength(COUNT);
    });

    it("repaints nothing when the seed range has not changed", () => {
      const { ground, colorVersion } = setup(kind);
      const range = { freeCells: [{ x: 1, y: 1 }], occupiedCells: [] };
      ground.setSeedRange(range);
      const version = colorVersion();

      ground.setSeedRange({ ...range });
      expect(colorVersion()).toBe(version);

      ground.setSeedRange({ freeCells: [], occupiedCells: [] });
      expect(colorVersion()).toBeGreaterThan(version);
    });

    it("tints the hovered slab, and only one at a time", () => {
      const { ground, cellsColored } = setup(kind);

      ground.setHovered({ x: 3, y: 2 });
      expect(cellsColored(hovered(SLAB_COLOR))).toEqual([{ x: 3, y: 2 }]);
      expect(cellsColored(SLAB_COLOR)).toHaveLength(COUNT - 1);

      ground.setHovered({ x: 0, y: 4 });
      expect(cellsColored(hovered(SLAB_COLOR))).toEqual([{ x: 0, y: 4 }]);
      expect(cellsColored(SLAB_COLOR)).toHaveLength(COUNT - 1);

      ground.setHovered(null);
      expect(cellsColored(SLAB_COLOR)).toHaveLength(COUNT);
    });

    it("repaints nothing while the pointer stays on the same slab", () => {
      const { ground, colorVersion } = setup(kind);
      ground.setHovered({ x: 3, y: 2 });
      const version = colorVersion();

      ground.setHovered({ x: 3, y: 2 });
      expect(colorVersion()).toBe(version);

      ground.setHovered(null);
      ground.setHovered(null);
      expect(colorVersion()).toBeGreaterThan(version);
    });

    it("tints a hovered slab from the tint it has: in range or not", () => {
      const { ground, colorOf, cellsColored } = setup(kind);
      const cell = { x: 1, y: 1 };
      const range = { freeCells: [cell], occupiedCells: [{ x: 2, y: 2 }] };
      const isHovered = (base: number) =>
        cellsColored(hovered(base)).some(
          ({ x, y }) => x === cell.x && y === cell.y,
        );

      ground.setSeedRange(range);
      ground.setHovered(cell);
      expect(isHovered(SLAB_IN_RANGE_COLOR)).toBe(true);

      // Elle sort de la portée sous le pointeur : elle reste survolée.
      ground.setSeedRange({ freeCells: [], occupiedCells: [] });
      expect(isHovered(SLAB_COLOR)).toBe(true);

      // Elle y revient, puis le pointeur s'en va : elle reste éclairée.
      ground.setSeedRange(range);
      ground.setHovered(null);
      expect(cellsColored(SLAB_IN_RANGE_COLOR)).toHaveLength(2);
      expect(colorOf(cell).getHex()).toBe(SLAB_IN_RANGE_COLOR);
    });
  },
);

describe("the colors of the ground", () => {
  it("tell apart a slab at rest, in range, and hovered", () => {
    const tints = [
      new Color(SLAB_COLOR),
      new Color(SLAB_IN_RANGE_COLOR),
      hovered(SLAB_COLOR),
      hovered(SLAB_IN_RANGE_COLOR),
    ].map((color) => color.getHexString());

    expect(new Set(tints).size).toBe(tints.length);
  });
});

describe("the diagnostic flash of a slab", () => {
  const CELL = { x: 2, y: 3 };
  const flashed = (base: Color | number, opacity: number): Color =>
    new Color(base).lerp(new Color(SLAB_FLASH_COLOR), opacity);
  const expectColor = (actual: Color, expected: Color): void => {
    expect(actual.r).toBeCloseTo(expected.r, 5);
    expect(actual.g).toBeCloseTo(expected.g, 5);
    expect(actual.b).toBeCloseTo(expected.b, 5);
  };

  it("tints only the slab it is given, as much as it is bright", () => {
    const { ground, colorOf, cellsColored } = setup("square");

    ground.setFlash(indexOf(CELL), 0.5);

    expectColor(colorOf(CELL), flashed(SLAB_COLOR, 0.5));
    expect(cellsColored(SLAB_COLOR)).toHaveLength(COUNT - 1);
  });

  it("covers the slab entirely at full brightness", () => {
    const { ground, colorOf } = setup("hex");

    ground.setFlash(indexOf(CELL), 1);

    expectColor(colorOf(CELL), new Color(SLAB_FLASH_COLOR));
  });

  it("gives the slab its own tint back when the flash ends", () => {
    const { ground, colorOf } = setup("square");
    ground.setSeedRange({ freeCells: [CELL], occupiedCells: [] });
    ground.setFlash(indexOf(CELL), 0.8);

    ground.setFlash(indexOf(CELL), 0);

    expectColor(colorOf(CELL), new Color(SLAB_IN_RANGE_COLOR));
  });

  it("is laid over the tint the slab already has", () => {
    const { ground, colorOf } = setup("square");
    ground.setHovered(CELL);

    ground.setFlash(indexOf(CELL), 0.25);

    expectColor(colorOf(CELL), flashed(hovered(SLAB_COLOR), 0.25));
  });

  it("outlives a change of the tint under it", () => {
    const { ground, colorOf } = setup("square");
    ground.setFlash(indexOf(CELL), 0.25);

    ground.setSeedRange({ freeCells: [CELL], occupiedCells: [] });

    expectColor(colorOf(CELL), flashed(SLAB_IN_RANGE_COLOR, 0.25));
  });

  it("keeps a brightness between nothing and everything", () => {
    const { ground, colorOf } = setup("square");

    ground.setFlash(indexOf(CELL), 7);
    expectColor(colorOf(CELL), new Color(SLAB_FLASH_COLOR));

    ground.setFlash(indexOf(CELL), -3);
    expectColor(colorOf(CELL), new Color(SLAB_COLOR));
  });

  it("sends nothing to the graphics card when the brightness is unchanged", () => {
    const { ground, colorVersion } = setup("square");
    ground.setFlash(indexOf(CELL), 0.5);
    const version = colorVersion();

    ground.setFlash(indexOf(CELL), 0.5);

    expect(colorVersion()).toBe(version);
  });

  it("ignores a slab that is not on the map", () => {
    const { ground, cellsColored } = setup("square");

    ground.setFlash(-1, 1);
    ground.setFlash(COUNT, 1);

    expect(cellsColored(SLAB_COLOR)).toHaveLength(COUNT);
  });
});
