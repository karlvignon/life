import { describe, expect, it } from "vitest";
import {
  nextRotation,
  oppositeOffset,
  rotatePattern,
  type CellIndex,
  type CellOffset,
  type GridBounds,
  type MapGrid,
} from "../grid";

/**
 * Ce que toute grille doit tenir, quelle que soit la forme de ses cases : le
 * moteur, le contenu et le client s'appuient sur ces propriétés, pas sur une
 * grille en particulier. Une nouvelle grille passe ce contrat avant de servir.
 */
export function describeMapGridContract(
  name: string,
  create: (bounds: GridBounds) => MapGrid,
): void {
  const BOUNDS: GridBounds = { width: 7, height: 6 };
  const grid = create(BOUNDS);

  const cells: CellOffset[] = [];
  for (let y = 0; y < BOUNDS.height; y++) {
    for (let x = 0; x < BOUNDS.width; x++) cells.push({ x, y });
  }
  /** Une case loin des bords, et une dans chaque coin. */
  const INTERIOR = [
    { x: 3, y: 2 },
    { x: 3, y: 3 },
  ];
  const CORNERS = [
    { x: 0, y: 0 },
    { x: BOUNDS.width - 1, y: 0 },
    { x: 0, y: BOUNDS.height - 1 },
    { x: BOUNDS.width - 1, y: BOUNDS.height - 1 },
  ];
  const OFFSETS = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -2, y: 1 },
    { x: 3, y: -2 },
    { x: -1, y: -3 },
  ];
  const sum = (a: CellOffset, b: CellOffset) => ({
    x: a.x + b.x,
    y: a.y + b.y,
  });
  const indexOf = ({ x, y }: CellOffset) => grid.indexOf(x, y);
  const neighborsOf = (position: CellOffset): CellIndex[] => {
    const visited: CellIndex[] = [];
    grid.forEachNeighborIndex(indexOf(position), (index) =>
      visited.push(index),
    );
    return visited;
  };
  const withinRange = (position: CellOffset, range: number): CellIndex[] => {
    const visited: CellIndex[] = [];
    grid.forEachIndexWithinRange(position.x, position.y, range, (index) =>
      visited.push(index),
    );
    return visited;
  };
  /** Nombre de pas du plus court chemin, de voisine en voisine. */
  const stepsFrom = (start: CellOffset): Map<CellIndex, number> => {
    const steps = new Map<CellIndex, number>([[indexOf(start), 0]]);
    const queue = [indexOf(start)];
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const current = queue[cursor]!;
      grid.forEachNeighborIndex(current, (neighbor) => {
        if (steps.has(neighbor)) return;
        steps.set(neighbor, steps.get(current)! + 1);
        queue.push(neighbor);
      });
    }
    return steps;
  };

  describe(`${name} : contrat d'une grille`, () => {
    it("stores its cells row by row", () => {
      expect(grid.width).toBe(BOUNDS.width);
      expect(grid.height).toBe(BOUNDS.height);
      cells.forEach((cell, rank) => {
        expect(grid.contains(cell.x, cell.y)).toBe(true);
        expect(indexOf(cell)).toBe(rank);
        expect(grid.positionOf(rank)).toEqual(cell);
      });
      for (const [x, y] of [
        [-1, 0],
        [0, -1],
        [BOUNDS.width, 0],
        [0, BOUNDS.height],
      ] as const) {
        expect(grid.contains(x, y)).toBe(false);
      }
    });

    it("moves by an offset the same way from anywhere, even off the map", () => {
      const positions = [...cells, { x: -3, y: -5 }, { x: 12, y: 9 }];
      for (const position of positions) {
        expect(grid.translate(position, { x: 0, y: 0 })).toEqual(position);
        for (const a of OFFSETS) {
          const moved = grid.translate(position, a);
          expect(grid.translate(moved, oppositeOffset(a))).toEqual(position);
          for (const b of OFFSETS) {
            expect(grid.translate(moved, b)).toEqual(
              grid.translate(position, sum(a, b)),
            );
          }
        }
      }
    });

    it("gives every cell away from the borders all its neighbours, row by row", () => {
      for (const position of INTERIOR) {
        const expected = grid.neighborOffsets.map((offset) =>
          indexOf(grid.translate(position, offset)),
        );
        expect(neighborsOf(position)).toEqual(expected);
        expect(new Set(expected).size).toBe(grid.neighborOffsets.length);
        expect([...expected].sort((a, b) => a - b)).toEqual(expected);
      }
    });

    it("gives a border cell only the neighbours that are on the map", () => {
      for (const corner of CORNERS) {
        const neighbors = neighborsOf(corner);
        expect(neighbors.length).toBeGreaterThan(0);
        expect(neighbors.length).toBeLessThan(grid.neighborOffsets.length);
        for (const index of neighbors) {
          const { x, y } = grid.positionOf(index);
          expect(grid.contains(x, y)).toBe(true);
        }
      }
    });

    it("makes neighbourhood mutual", () => {
      for (const cell of cells) {
        for (const neighbor of neighborsOf(cell)) {
          expect(neighborsOf(grid.positionOf(neighbor))).toContain(
            indexOf(cell),
          );
        }
      }
    });

    it("measures the distance as the number of steps between neighbours", () => {
      for (const start of [...INTERIOR, ...CORNERS]) {
        const steps = stepsFrom(start);
        expect(steps.size).toBe(cells.length);
        for (const cell of cells) {
          expect(grid.distance(start, cell)).toBe(steps.get(indexOf(cell)));
          expect(grid.distance(cell, start)).toBe(grid.distance(start, cell));
        }
      }
    });

    it("covers exactly the cells within a range, row by row", () => {
      for (const center of [...INTERIOR, ...CORNERS]) {
        for (const range of [0, 1, 2, 3, 20]) {
          const expected = cells
            .filter((cell) => grid.distance(center, cell) <= range)
            .map(indexOf);
          expect(withinRange(center, range)).toEqual(expected);
        }
      }
    });

    it("has evenly spaced orientations that come back to the start", () => {
      const { rotations } = grid;
      const step = 360 / rotations.length;
      expect(rotations).toEqual(rotations.map((_, rank) => rank * step));
      let rotation = rotations[0]!;
      for (const expected of rotations) {
        expect(rotation).toBe(expected);
        rotation = nextRotation(grid, rotation);
      }
      expect(rotation).toBe(rotations[0]);
    });

    it("rotates an offset without changing its length", () => {
      const origin = INTERIOR[0]!;
      const lengthOf = (offset: CellOffset) =>
        grid.distance(origin, grid.translate(origin, offset));
      for (const offset of OFFSETS) {
        expect(grid.rotateOffset(offset, 0)).toEqual(offset);
        let turned = offset;
        for (const rotation of grid.rotations) {
          // Tourner pas à pas ou d'un coup mène au même décalage.
          expect(grid.rotateOffset(offset, rotation)).toEqual(turned);
          expect(grid.rotateOffset(offset, rotation - 360)).toEqual(turned);
          expect(lengthOf(turned)).toBe(lengthOf(offset));
          turned = grid.rotateOffset(turned, grid.rotations[1]!);
        }
        expect(turned).toEqual(offset);
      }
    });

    it("turns the neighbours of a cell into one another", () => {
      const keys = (offsets: ReadonlyArray<CellOffset>) =>
        offsets.map(({ x, y }) => `${x},${y}`).sort();
      for (const rotation of grid.rotations) {
        expect(
          keys(
            grid.neighborOffsets.map((offset) =>
              grid.rotateOffset(offset, rotation),
            ),
          ),
        ).toEqual(keys(grid.neighborOffsets));
      }
    });

    it("does not rotate by an angle that is not one of its orientations", () => {
      const between = grid.rotations[1]! / 2;
      for (const offset of OFFSETS) {
        expect(grid.rotateOffset(offset, between)).toEqual(offset);
      }
    });

    it("rotates a pattern inside its rotated bounds, as it rotates an offset", () => {
      const bounds: GridBounds = { width: 4, height: 2 };
      const pattern: CellOffset[] = [];
      for (let y = 0; y < bounds.height; y++) {
        for (let x = 0; x < bounds.width; x++) pattern.push({ x, y });
      }
      const still = rotatePattern(grid, bounds, 0);
      expect(still.bounds).toEqual(bounds);
      expect(pattern.map((cell) => still.rotate(cell))).toEqual(pattern);

      for (const rotation of grid.rotations) {
        const turned = rotatePattern(grid, bounds, rotation);
        const placed = pattern.map((cell) => turned.rotate(cell));
        for (const cell of placed) {
          expect(cell.x).toBeGreaterThanOrEqual(0);
          expect(cell.y).toBeGreaterThanOrEqual(0);
          expect(cell.x).toBeLessThan(turned.bounds.width);
          expect(cell.y).toBeLessThan(turned.bounds.height);
        }
        // Chaque case du motif garde une case à elle.
        expect(new Set(placed.map(({ x, y }) => `${x},${y}`)).size).toBe(
          pattern.length,
        );
        const [first, last] = [pattern[0]!, pattern[pattern.length - 1]!];
        const [turnedFirst, turnedLast] = [
          placed[0]!,
          placed[placed.length - 1]!,
        ];
        expect({
          x: turnedLast.x - turnedFirst.x,
          y: turnedLast.y - turnedFirst.y,
        }).toEqual(
          grid.rotateOffset(
            { x: last.x - first.x, y: last.y - first.y },
            rotation,
          ),
        );
      }
    });
  });
}
