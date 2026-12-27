import { describe, expect, it } from "vitest";
import {
  nextRotation,
  oppositeOffset,
  rotatePattern,
  scaleOffset,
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

  /** Les cases « à côté » d'une case qui sont sur la carte. */
  const besideOf = (index: CellIndex): CellIndex[] =>
    grid.adjacentOffsets
      .map((offset) => grid.translate(grid.positionOf(index), offset))
      .filter(({ x, y }) => grid.contains(x, y))
      .map(indexOf);
  /**
   * Nombre de pas du plus court chemin, de case « à côté » en case « à
   * côté », sans passer par une case bloquée : la référence à laquelle la
   * recherche de chemin se mesure.
   */
  const pathStepsFrom = (
    start: CellOffset,
    isBlocked: (index: CellIndex) => boolean = () => false,
  ): Map<CellIndex, number> => {
    const steps = new Map<CellIndex, number>([[indexOf(start), 0]]);
    const queue = [indexOf(start)];
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const current = queue[cursor]!;
      for (const next of besideOf(current)) {
        if (steps.has(next) || isBlocked(next)) continue;
        steps.set(next, steps.get(current)! + 1);
        queue.push(next);
      }
    }
    return steps;
  };
  const isBeside = (a: CellOffset, b: CellOffset) =>
    grid.stepLength(grid.offsetBetween(a, b)) === 1;
  /** Un mur d'une colonne, ouvert à un seul bout. */
  const WALLS: ReadonlyArray<(index: CellIndex) => boolean> = [
    (index) => {
      const { x, y } = grid.positionOf(index);
      return x === 3 && y !== 0;
    },
    (index) => {
      const { x, y } = grid.positionOf(index);
      return x === 2 && y !== BOUNDS.height - 1;
    },
  ];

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

  describe(`${name} : chemins`, () => {
    it("finds the offset between two positions, the reverse of a move", () => {
      const positions = [...cells, { x: -3, y: -5 }, { x: 12, y: 9 }];
      for (const position of positions) {
        for (const offset of OFFSETS) {
          expect(
            grid.offsetBetween(position, grid.translate(position, offset)),
          ).toEqual(offset);
        }
      }
      for (const start of [...INTERIOR, ...CORNERS]) {
        for (const cell of cells) {
          expect(
            grid.translate(start, grid.offsetBetween(start, cell)),
          ).toEqual(cell);
        }
      }
    });

    it("counts a path step as a move to a cell beside", () => {
      expect(grid.stepLength({ x: 0, y: 0 })).toBe(0);
      for (const offset of grid.adjacentOffsets) {
        expect(grid.stepLength(offset)).toBe(1);
      }
      for (const start of [...INTERIOR, ...CORNERS]) {
        const steps = pathStepsFrom(start);
        expect(steps.size).toBe(cells.length);
        for (const cell of cells) {
          expect(grid.stepLength(grid.offsetBetween(start, cell))).toBe(
            steps.get(indexOf(cell)),
          );
        }
      }
    });

    it("draws a straight path from one cell to another, one cell beside the last", () => {
      for (const start of cells) {
        for (const end of cells) {
          const path = grid.findStraightPath(start, end);
          expect(path[0]).toEqual(start);
          expect(path[path.length - 1]).toEqual(end);
          expect(path).toHaveLength(
            grid.stepLength(grid.offsetBetween(start, end)) + 1,
          );
          for (let rank = 1; rank < path.length; rank++) {
            expect(isBeside(path[rank - 1]!, path[rank]!)).toBe(true);
          }
        }
      }
    });

    it("draws the same straight line from anywhere", () => {
      for (const start of [...INTERIOR, ...CORNERS]) {
        for (const end of cells) {
          const offset = grid.offsetBetween(start, end);
          expect(grid.findStraightPath(start, end)).toEqual(
            grid
              .straightLine(offset)
              .map((step) => grid.translate(start, step)),
          );
        }
      }
    });

    it("goes straight along each direction beside a cell", () => {
      for (const direction of grid.adjacentOffsets) {
        expect(grid.straightLine(scaleOffset(direction, 3))).toEqual([
          { x: 0, y: 0 },
          direction,
          scaleOffset(direction, 2),
          scaleOffset(direction, 3),
        ]);
      }
    });

    it("extends a straight line without changing what is already drawn", () => {
      // Bien plus loin que la carte du test : c'est sur de longues lignes
      // qu'une égalité entre deux cases se trancherait d'un côté puis de
      // l'autre.
      const REACH = 16;
      const offsets: CellOffset[] = [];
      for (let x = -REACH; x <= REACH; x++) {
        for (let y = -REACH; y <= REACH; y++) offsets.push({ x, y });
      }
      for (const offset of offsets) {
        const once = grid.straightLine(offset);
        for (const times of [2, 3, 5, 7]) {
          const expected: CellOffset[] = [{ x: 0, y: 0 }];
          for (let lap = 0; lap < times; lap++) {
            const from = scaleOffset(offset, lap);
            expected.push(...once.slice(1).map((step) => sum(from, step)));
          }
          expect(grid.straightLine(scaleOffset(offset, times))).toEqual(
            expected,
          );
        }
      }
    });

    it("finds a path as short as the straight one when nothing is in the way", () => {
      const free = () => false;
      for (const start of [...INTERIOR, ...CORNERS]) {
        for (const end of cells) {
          const path = grid.findContourningPath(start, end, free);
          expect(path[0]).toEqual(start);
          expect(path[path.length - 1]).toEqual(end);
          expect(path).toHaveLength(grid.findStraightPath(start, end).length);
          for (let rank = 1; rank < path.length; rank++) {
            expect(isBeside(path[rank - 1]!, path[rank]!)).toBe(true);
          }
        }
      }
    });

    it("heads for its target on open ground, without looking at the cells around its path", () => {
      for (const start of CORNERS) {
        for (const end of INTERIOR) {
          let examined = 0;
          const path = grid.findContourningPath(start, end, () => {
            examined++;
            return false;
          });
          // Chaque case du chemin regarde ses voisines, et aucune autre case
          // n'en regarde : la plus avancée passe toujours la première.
          expect(examined).toBeLessThanOrEqual(
            (path.length - 1) * grid.adjacentOffsets.length,
          );
          expect(path.length).toBeGreaterThan(2);
        }
      }
    });

    it("goes round what is in the way by the shortest path there is", () => {
      for (const isBlocked of WALLS) {
        for (const start of CORNERS) {
          const steps = pathStepsFrom(start, isBlocked);
          for (const end of cells) {
            const path = grid.findContourningPath(start, end, isBlocked);
            const shortest = steps.get(indexOf(end));
            if (isBlocked(indexOf(end)) || shortest === undefined) {
              expect(path).toEqual([]);
              continue;
            }
            expect(path).toHaveLength(shortest + 1);
            expect(path[0]).toEqual(start);
            expect(path[path.length - 1]).toEqual(end);
            for (let rank = 1; rank < path.length; rank++) {
              expect(isBlocked(indexOf(path[rank]!))).toBe(false);
              expect(isBeside(path[rank - 1]!, path[rank]!)).toBe(true);
            }
          }
        }
      }
    });

    it("leaves from a blocked cell, but never ends on one", () => {
      const [start, end] = [CORNERS[0]!, CORNERS[3]!];
      const onlyStart = (index: CellIndex) => index === indexOf(start);
      expect(
        grid.findContourningPath(start, end, onlyStart).length,
      ).toBeGreaterThan(1);
      const onlyEnd = (index: CellIndex) => index === indexOf(end);
      expect(grid.findContourningPath(start, end, onlyEnd)).toEqual([]);
    });

    it("finds no path to a cell that is walled in", () => {
      const end = INTERIOR[0]!;
      const around = new Set(besideOf(indexOf(end)));
      for (const start of CORNERS) {
        expect(
          grid.findContourningPath(start, end, (index) => around.has(index)),
        ).toEqual([]);
      }
    });

    it("stays where it is when it is already there, and nowhere off the map", () => {
      const free = () => false;
      const cell = INTERIOR[0]!;
      expect(grid.findContourningPath(cell, cell, free)).toEqual([cell]);
      expect(grid.findStraightPath(cell, cell)).toEqual([cell]);
      const outside = { x: -1, y: 0 };
      expect(grid.findContourningPath(cell, outside, free)).toEqual([]);
      expect(grid.findContourningPath(outside, cell, free)).toEqual([]);
    });

    it("finds the same path every time", () => {
      for (const isBlocked of WALLS) {
        for (const start of CORNERS) {
          for (const end of [...INTERIOR, ...CORNERS]) {
            expect(grid.findContourningPath(start, end, isBlocked)).toEqual(
              grid.findContourningPath(start, end, isBlocked),
            );
          }
        }
      }
    });
  });
}
