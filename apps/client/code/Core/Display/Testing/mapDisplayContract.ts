import { describe, expect, it } from "vitest";
import type { CellOffset, MapGrid } from "@/shared/content/map/grid";
import { createMapGrid } from "@/shared/content/map/mapGrid";
import {
  offsetsExtent,
  pathBounds,
  type DisplayPath,
  type DisplayPoint,
  type MapDisplay,
} from "../MapDisplay";

/**
 * Ce que tout affichage de carte doit tenir, quelle que soit la forme de ses
 * cases : les renderers, la souris et la caméra s'appuient sur ces
 * propriétés, pas sur un affichage en particulier.
 */
export function describeMapDisplayContract(
  name: string,
  create: (cellSize: number) => MapDisplay,
): void {
  const CELL_SIZE = 16;
  const BOUNDS = { width: 7, height: 6 };
  const display = create(CELL_SIZE);
  const grid: MapGrid = createMapGrid(display.kind, BOUNDS);

  const cells: CellOffset[] = [];
  for (let y = 0; y < BOUNDS.height; y++) {
    for (let x = 0; x < BOUNDS.width; x++) cells.push({ x, y });
  }
  const OFFSETS = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -2, y: 1 },
    { x: 3, y: -2 },
    { x: -1, y: -3 },
  ];

  const pointsOf = (path: DisplayPath): DisplayPoint[] => {
    const points: DisplayPoint[] = [];
    for (let index = 0; index < path.length; index += 2) {
      points.push({ x: path[index]!, y: path[index + 1]! });
    }
    return points;
  };
  /** Point à mi-chemin, à `ratio` près, entre le centre et un sommet. */
  const toward = (
    center: DisplayPoint,
    point: DisplayPoint,
    ratio: number,
  ) => ({
    x: center.x + (point.x - center.x) * ratio,
    y: center.y + (point.y - center.y) * ratio,
  });
  const expectPoint = (actual: DisplayPoint, expected: DisplayPoint) => {
    expect(actual.x).toBeCloseTo(expected.x, 9);
    expect(actual.y).toBeCloseTo(expected.y, 9);
  };
  /** Aire d'un polygone (formule du lacet). */
  const areaOf = (path: DisplayPath): number => {
    const points = pointsOf(path);
    let twice = 0;
    points.forEach((point, index) => {
      const next = points[(index + 1) % points.length]!;
      twice += point.x * next.y - next.x * point.y;
    });
    return Math.abs(twice) / 2;
  };

  describe(`${name} : contrat d'un affichage de carte`, () => {
    it("is the display of the grid of the same kind", () => {
      expect(display.kind).toBe(grid.kind);
      expect(display.cellSize).toBe(CELL_SIZE);
    });

    it("finds each cell under its own centre", () => {
      for (const cell of cells) {
        const center = display.cellCenter(cell.x, cell.y);
        expect(display.cellAt(center.x, center.y)).toEqual(cell);
      }
    });

    it("finds each cell under any point inside its outline", () => {
      for (const cell of cells) {
        const center = display.cellCenter(cell.x, cell.y);
        const corners = pointsOf(display.cellOutline(cell.x, cell.y));
        corners.forEach((corner, index) => {
          const next = corners[(index + 1) % corners.length]!;
          const edge = toward(corner, next, 0.5);
          for (const point of [corner, edge]) {
            for (const ratio of [0.25, 0.75, 0.999]) {
              const inside = toward(center, point, ratio);
              expect(display.cellAt(inside.x, inside.y)).toEqual(cell);
            }
          }
        });
      }
    });

    it("finds a neighbour just across each side of a cell", () => {
      const cell = { x: 3, y: 2 };
      const center = display.cellCenter(cell.x, cell.y);
      const corners = pointsOf(display.cellOutline(cell.x, cell.y));
      const neighbors = new Set<string>();
      corners.forEach((corner, index) => {
        const next = corners[(index + 1) % corners.length]!;
        const across = toward(center, toward(corner, next, 0.5), 1.01);
        const found = display.cellAt(across.x, across.y);
        expect(grid.distance(cell, found)).toBe(1);
        neighbors.add(`${found.x},${found.y}`);
      });
      // Une case a autant de côtés que de cases « à côté ».
      expect(corners).toHaveLength(grid.adjacentOffsets.length);
      expect(neighbors.size).toBe(grid.adjacentOffsets.length);
    });

    it("finds cells outside the map too: the caller checks the bounds", () => {
      const before = display.cellCenter(-2, -3);
      expect(display.cellAt(before.x, before.y)).toEqual({ x: -2, y: -3 });
      const after = display.cellCenter(BOUNDS.width + 1, BOUNDS.height + 4);
      expect(display.cellAt(after.x, after.y)).toEqual({
        x: BOUNDS.width + 1,
        y: BOUNDS.height + 4,
      });
    });

    it("moves by the vector of an offset from the centre of a cell to the centre of the cell it reaches", () => {
      for (const cell of cells) {
        const from = display.cellCenter(cell.x, cell.y);
        for (const offset of OFFSETS) {
          const reached = grid.translate(cell, offset);
          const vector = display.offsetVector(offset);
          expectPoint(
            { x: from.x + vector.x, y: from.y + vector.y },
            display.cellCenter(reached.x, reached.y),
          );
        }
      }
    });

    it("gives an offset a vector that adds up and scales with it", () => {
      for (const a of OFFSETS) {
        const first = display.offsetVector(a);
        expectPoint(display.offsetVector({ x: a.x * 2.5, y: a.y * 2.5 }), {
          x: first.x * 2.5,
          y: first.y * 2.5,
        });
        for (const b of OFFSETS) {
          const second = display.offsetVector(b);
          expectPoint(display.offsetVector({ x: a.x + b.x, y: a.y + b.y }), {
            x: first.x + second.x,
            y: first.y + second.y,
          });
        }
      }
    });

    it("puts two neighbours one cell size apart, whatever the side", () => {
      for (const offset of grid.adjacentOffsets) {
        const { x, y } = display.offsetVector(offset);
        expect(Math.hypot(x, y)).toBeCloseTo(CELL_SIZE, 9);
      }
    });

    it("outlines a cell around its centre, one cell size from side to side", () => {
      for (const cell of [
        { x: 0, y: 0 },
        { x: 3, y: 2 },
        { x: 4, y: 3 },
      ]) {
        const center = display.cellCenter(cell.x, cell.y);
        const outline = display.cellOutline(cell.x, cell.y);
        const bounds = pathBounds(outline);
        expect(bounds.x + bounds.width / 2).toBeCloseTo(center.x, 9);
        expect(bounds.y + bounds.height / 2).toBeCloseTo(center.y, 9);
        expect(bounds.width).toBeCloseTo(CELL_SIZE, 9);
        const around = display.outline(center.x, center.y);
        around.forEach((value, index) =>
          expect(value).toBeCloseTo(outline[index]!, 9),
        );
      }
    });

    it("shrinks an outline by moving each side in, without moving its centre", () => {
      const inset = 3;
      const full = display.outline(40, 50);
      const small = display.outline(40, 50, inset);
      const bounds = pathBounds(small);
      expect(small).toHaveLength(full.length);
      expect(bounds.x + bounds.width / 2).toBeCloseTo(40, 9);
      expect(bounds.y + bounds.height / 2).toBeCloseTo(50, 9);
      expect(bounds.width).toBeCloseTo(CELL_SIZE - inset * 2, 9);
      // Même forme : l'aire suit le carré du rapport des tailles.
      const ratio = (CELL_SIZE - inset * 2) / CELL_SIZE;
      expect(areaOf(small)).toBeCloseTo(areaOf(full) * ratio * ratio, 6);
    });

    it("tiles the map: the cells cover it without overlapping", () => {
      const fill = display.mapFill(BOUNDS);
      const covered = fill.reduce((total, path) => total + areaOf(path), 0);
      const cellArea = areaOf(display.outline(0, 0));
      expect(covered).toBeCloseTo(cellArea * cells.length, 6);
    });

    it("sizes the map as the frame around all its cells", () => {
      const size = display.mapSize(BOUNDS);
      const frame = pathBounds(
        ...cells.map(({ x, y }) => display.cellOutline(x, y)),
      );
      expect(frame.x).toBeCloseTo(0, 9);
      expect(frame.y).toBeCloseTo(0, 9);
      expect(size.width).toBeCloseTo(frame.width, 9);
      expect(size.height).toBeCloseTo(frame.height, 9);
      const fill = pathBounds(...display.mapFill(BOUNDS));
      expect(fill.width).toBeCloseTo(frame.width, 9);
      expect(fill.height).toBeCloseTo(frame.height, 9);
      const lines = pathBounds(...display.gridLines(BOUNDS));
      expect(lines.width).toBeCloseTo(frame.width, 9);
      expect(lines.height).toBeCloseTo(frame.height, 9);
    });

    it("frames any block of cells", () => {
      for (const [x, y, columns, rows] of [
        [0, 0, 1, 1],
        [2, 1, 1, 1],
        [2, 1, 3, 1],
        [1, 2, 2, 3],
        [3, 3, 4, 2],
      ] as const) {
        const block: DisplayPath[] = [];
        for (let row = y; row < y + rows; row++) {
          for (let column = x; column < x + columns; column++) {
            block.push(display.cellOutline(column, row));
          }
        }
        const expected = pathBounds(...block);
        const frame = display.cellsRect(x, y, columns, rows);
        expect(frame.x).toBeCloseTo(expected.x, 9);
        expect(frame.y).toBeCloseTo(expected.y, 9);
        expect(frame.width).toBeCloseTo(expected.width, 9);
        expect(frame.height).toBeCloseTo(expected.height, 9);
      }
      // Un bloc sans case n'a pas d'étendue.
      const empty = display.cellsRect(2, 1, 0, 3);
      expect(empty.width * empty.height).toBe(0);
    });

    it("has nothing to draw for a map without cells", () => {
      for (const bounds of [
        { width: 0, height: 4 },
        { width: 4, height: 0 },
      ]) {
        expect(display.mapFill(bounds)).toEqual([]);
        expect(display.gridLines(bounds)).toEqual([]);
        expect(
          display.mapSize(bounds).width * display.mapSize(bounds).height,
        ).toBe(0);
      }
    });

    it("draws each side of each cell in the grid lines, once", () => {
      const key = (a: DisplayPoint, b: DisplayPoint) => {
        const name = (point: DisplayPoint) =>
          `${point.x.toFixed(3)},${point.y.toFixed(3)}`;
        return [name(a), name(b)].sort().join(" ");
      };
      const sides = new Set<string>();
      for (const { x, y } of cells) {
        const corners = pointsOf(display.cellOutline(x, y));
        corners.forEach((corner, index) =>
          sides.add(key(corner, corners[(index + 1) % corners.length]!)),
        );
      }
      // Une ligne du quadrillage peut longer plusieurs cases : on la découpe
      // aux sommets des cases qu'elle traverse.
      const corners = cells.flatMap(({ x, y }) =>
        pointsOf(display.cellOutline(x, y)),
      );
      const drawn: string[] = [];
      for (const line of display.gridLines(BOUNDS)) {
        const points = pointsOf(line);
        for (let index = 0; index + 1 < points.length; index++) {
          const from = points[index]!;
          const to = points[index + 1]!;
          const length = Math.hypot(to.x - from.x, to.y - from.y);
          const stops = corners
            .map((corner) => {
              const along =
                ((corner.x - from.x) * (to.x - from.x) +
                  (corner.y - from.y) * (to.y - from.y)) /
                length;
              const aside =
                ((corner.x - from.x) * (to.y - from.y) -
                  (corner.y - from.y) * (to.x - from.x)) /
                length;
              return { along, aside };
            })
            .filter(
              ({ along, aside }) =>
                Math.abs(aside) < 1e-6 &&
                along > -1e-6 &&
                along < length + 1e-6,
            )
            .map(({ along }) => Number(along.toFixed(6)));
          const ordered = [...new Set(stops)].sort((a, b) => a - b);
          for (let stop = 0; stop + 1 < ordered.length; stop++) {
            const at = (along: number) => ({
              x: from.x + ((to.x - from.x) * along) / length,
              y: from.y + ((to.y - from.y) * along) / length,
            });
            drawn.push(key(at(ordered[stop]!), at(ordered[stop + 1]!)));
          }
        }
      }
      expect(new Set(drawn).size).toBe(drawn.length);
      expect(new Set(drawn)).toEqual(sides);
    });

    it("points forward to the cell in front, for each orientation of the grid", () => {
      const cell = { x: 3, y: 2 };
      const from = display.cellCenter(cell.x, cell.y);
      for (const rotation of grid.rotations) {
        const front = grid.translate(
          cell,
          grid.rotateOffset(grid.forward, rotation),
        );
        const to = display.cellCenter(front.x, front.y);
        const forward = display.forwardVector(rotation);
        expect(Math.hypot(forward.x, forward.y)).toBeCloseTo(1, 9);
        expectPoint(
          {
            x: from.x + forward.x * CELL_SIZE,
            y: from.y + forward.y * CELL_SIZE,
          },
          to,
        );
      }
    });

    it("turns forward clockwise on screen, by even steps", () => {
      const angles = grid.rotations.map((rotation) => {
        const { x, y } = display.forwardVector(rotation);
        return (Math.atan2(y, x) * 180) / Math.PI;
      });
      grid.rotations.forEach((rotation, index) => {
        const turned = (((angles[index]! - angles[0]!) % 360) + 360) % 360;
        expect(turned).toBeCloseTo(rotation, 6);
      });
    });

    it("frames the cells of a pattern around its origin", () => {
      const offsets = [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 1, y: 2 },
      ];
      const expected = pathBounds(
        ...offsets.map((offset) => {
          const cell = grid.translate({ x: 2, y: 2 }, offset);
          return display.cellOutline(cell.x, cell.y);
        }),
      );
      const origin = display.cellCenter(2, 2);
      const extent = offsetsExtent(display, offsets);
      expect(extent.x + origin.x).toBeCloseTo(expected.x, 9);
      expect(extent.y + origin.y).toBeCloseTo(expected.y, 9);
      expect(extent.width).toBeCloseTo(expected.width, 9);
      expect(extent.height).toBeCloseTo(expected.height, 9);
    });

    it("scales with the cell size", () => {
      const twice = create(CELL_SIZE * 2);
      const center = display.cellCenter(4, 3);
      expectPoint(twice.cellCenter(4, 3), { x: center.x * 2, y: center.y * 2 });
      expect(twice.mapSize(BOUNDS).width).toBeCloseTo(
        display.mapSize(BOUNDS).width * 2,
        9,
      );
      expect(twice.pitch.x).toBeCloseTo(display.pitch.x * 2, 9);
      expect(twice.pitch.y).toBeCloseTo(display.pitch.y * 2, 9);
    });

    it("steps by its pitch from a column to the next and from a row to the one two below", () => {
      const origin = display.cellCenter(1, 1);
      expectPoint(display.cellCenter(2, 1), {
        x: origin.x + display.pitch.x,
        y: origin.y,
      });
      expectPoint(display.cellCenter(1, 3), {
        x: origin.x,
        y: origin.y + display.pitch.y * 2,
      });
    });
  });
}
