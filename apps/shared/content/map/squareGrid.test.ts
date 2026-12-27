import { describe, expect, it } from "vitest";
import {
  lineOffsets,
  rotatePattern,
  starOffsets,
  type CellOffset,
} from "./grid";
import { describeMapGridContract } from "./Testing/mapGridContract";
import {
  CELL_ROTATIONS,
  CROSS_NEIGHBOR_OFFSETS,
  FULL_NEIGHBORHOOD_SIZE,
  MOORE_NEIGHBOR_OFFSETS,
  SQUARE_SHAPE,
  squareGrid,
} from "./squareGrid";

describeMapGridContract("grille carrée", squareGrid);

const grid = squareGrid({ width: 7, height: 6 });
const keys = (offsets: ReadonlyArray<CellOffset>) =>
  offsets.map(({ x, y }) => `${x},${y}`);

describe("grille carrée", () => {
  it("has four orientations, a quarter turn apart", () => {
    expect(grid.kind).toBe("square");
    expect(grid.rotations).toEqual([0, 90, 180, 270]);
    expect(grid.rotations).toBe(CELL_ROTATIONS);
  });

  it("counts the diagonals among the neighbours of a cell", () => {
    expect(grid.neighborOffsets).toBe(MOORE_NEIGHBOR_OFFSETS);
    expect(FULL_NEIGHBORHOOD_SIZE).toBe(8);
    expect(grid.distance({ x: 2, y: 2 }, { x: 3, y: 3 })).toBe(1);
    expect(grid.distance({ x: 2, y: 2 }, { x: 5, y: 3 })).toBe(3);
  });

  it("adds an offset to a position coordinate by coordinate", () => {
    expect(grid.translate({ x: 2, y: 3 }, { x: -1, y: 2 })).toEqual({
      x: 1,
      y: 5,
    });
  });

  it("turns north into east, south and west", () => {
    const north = { x: 0, y: -1 };
    expect(
      grid.rotations.map((rotation) => grid.rotateOffset(north, rotation)),
    ).toEqual([
      { x: 0, y: -1 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
    ]);
  });

  it("keeps the direct neighbours among the neighbours, north first", () => {
    expect(keys(CROSS_NEIGHBOR_OFFSETS)).toEqual([
      "0,-1",
      "1,0",
      "0,1",
      "-1,0",
    ]);
    for (const key of keys(CROSS_NEIGHBOR_OFFSETS)) {
      expect(keys(MOORE_NEIGHBOR_OFFSETS)).toContain(key);
    }
  });

  it("draws a cross arm by arm, and a line northwards", () => {
    expect(keys(starOffsets(SQUARE_SHAPE, 2))).toEqual([
      "0,-1",
      "0,-2",
      "1,0",
      "2,0",
      "0,1",
      "0,2",
      "-1,0",
      "-2,0",
    ]);
    expect(keys(lineOffsets(SQUARE_SHAPE, 3))).toEqual([
      "0,-1",
      "0,-2",
      "0,-3",
    ]);
  });

  it("turns a pattern around the top-left corner of its bounds", () => {
    // Un motif de 3 × 2 : ses coins, puis une case du milieu.
    const bounds = { width: 3, height: 2 };
    const cells = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 1, y: 1 },
    ];
    const turned = (rotation: number) => {
      const pattern = rotatePattern(grid, bounds, rotation);
      return { bounds: pattern.bounds, cells: keys(cells.map(pattern.rotate)) };
    };
    expect(turned(90)).toEqual({
      bounds: { width: 2, height: 3 },
      cells: ["1,0", "1,2", "0,1"],
    });
    expect(turned(180)).toEqual({
      bounds: { width: 3, height: 2 },
      cells: ["2,1", "0,1", "1,0"],
    });
    expect(turned(270)).toEqual({
      bounds: { width: 2, height: 3 },
      cells: ["0,2", "0,0", "1,1"],
    });
  });

  it("counts a diagonal as two path steps, though it is one neighbour away", () => {
    expect(grid.stepLength({ x: 1, y: 1 })).toBe(2);
    expect(grid.offsetLength({ x: 1, y: 1 })).toBe(1);
    expect(grid.stepLength({ x: -3, y: 2 })).toBe(5);
  });

  it("draws a straight path through the sides of its cells, never a corner", () => {
    const path = (from: CellOffset, to: CellOffset) =>
      keys(grid.findStraightPath(from, to));
    // Une pente douce : trois colonnes pour une ligne.
    expect(path({ x: 0, y: 0 }, { x: 3, y: 1 })).toEqual([
      "0,0",
      "1,0",
      "2,0",
      "2,1",
      "3,1",
    ]);
    // Une diagonale est un escalier.
    expect(path({ x: 0, y: 0 }, { x: 2, y: 2 })).toEqual([
      "0,0",
      "1,0",
      "1,1",
      "2,1",
      "2,2",
    ]);
    expect(path({ x: 5, y: 4 }, { x: 1, y: 3 })).toEqual([
      "5,4",
      "4,4",
      "3,4",
      "3,3",
      "2,3",
      "1,3",
    ]);
  });

  it("goes round a wall by its nearest end", () => {
    // Colonnes 0 à 6, lignes 0 à 5 ; le mur occupe la colonne 3, des lignes
    // 1 à 4. D = départ, A = arrivée, * = le chemin.
    //
    //   . . * * * * .        . . . . . . .
    //   . . * # . * .        . . . # . . .
    //   . D * # . A .        . . . # . . .
    //   . . . # . . .        . D * # * A .
    //   . . . # . . .        . . * # * . .
    //   . . . . . . .        . . * * * . .
    const isWall = (index: number) => {
      const { x, y } = grid.positionOf(index);
      return x === 3 && y >= 1 && y <= 4;
    };
    expect(
      keys(grid.findContourningPath({ x: 1, y: 2 }, { x: 5, y: 2 }, isWall)),
    ).toEqual(["1,2", "2,2", "2,1", "2,0", "3,0", "4,0", "5,0", "5,1", "5,2"]);
    expect(
      keys(grid.findContourningPath({ x: 1, y: 3 }, { x: 5, y: 3 }, isWall)),
    ).toEqual(["1,3", "2,3", "2,4", "2,5", "3,5", "4,5", "4,4", "4,3", "5,3"]);
  });
});
