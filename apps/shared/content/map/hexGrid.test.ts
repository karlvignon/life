import { describe, expect, it } from "vitest";
import type { CellIndex, CellOffset } from "./grid";
import {
  HEX_NEIGHBOR_OFFSETS,
  fromAxial,
  hexGrid,
  hexLength,
  toAxial,
} from "./hexGrid";
import { describeMapGridContract } from "./Testing/mapGridContract";

describeMapGridContract("grille hexagonale", hexGrid);

const WIDTH = 7;
const HEIGHT = 6;
const grid = hexGrid({ width: WIDTH, height: HEIGHT });

function neighborsOf(x: number, y: number): CellOffset[] {
  const neighbors: CellOffset[] = [];
  grid.forEachNeighborIndex(grid.indexOf(x, y), (index) =>
    neighbors.push(grid.positionOf(index)),
  );
  return neighbors;
}

function withinRange(x: number, y: number, range: number): CellIndex[] {
  const cells: CellIndex[] = [];
  grid.forEachIndexWithinRange(x, y, range, (index) => cells.push(index));
  return cells;
}

describe("grille hexagonale", () => {
  it("has six orientations, a sixth of a turn apart", () => {
    expect(grid.kind).toBe("hex");
    expect(grid.rotations).toEqual([0, 60, 120, 180, 240, 300]);
  });

  it("has six neighbours per cell, none of them diagonal", () => {
    expect(grid.neighborOffsets).toBe(HEX_NEIGHBOR_OFFSETS);
    expect(grid.neighborOffsets).toHaveLength(6);
  });

  it("finds the neighbours of a cell on an even row", () => {
    // Les lignes impaires sont décalées d'une demi-case vers la droite : les
    // voisines du dessus et du dessous sont à gauche et au-dessus.
    expect(neighborsOf(3, 2)).toEqual([
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 2, y: 2 },
      { x: 4, y: 2 },
      { x: 2, y: 3 },
      { x: 3, y: 3 },
    ]);
  });

  it("finds the neighbours of a cell on an odd row", () => {
    expect(neighborsOf(3, 3)).toEqual([
      { x: 3, y: 2 },
      { x: 4, y: 2 },
      { x: 2, y: 3 },
      { x: 4, y: 3 },
      { x: 3, y: 4 },
      { x: 4, y: 4 },
    ]);
  });

  it("uses the axial coordinates of the Catlike Coding hex map", () => {
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const axial = toAxial({ x, y });
        // HexCoordinates.FromOffsetCoordinates : (x - z / 2, z).
        expect(axial).toEqual({ x: x - Math.trunc(y / 2), y });
        expect(fromAxial(axial)).toEqual({ x, y });
        // Index d'une case touchée : X + Z * width + Z / 2.
        expect(axial.x + axial.y * WIDTH + Math.trunc(axial.y / 2)).toBe(
          grid.indexOf(x, y),
        );
      }
    }
  });

  it("measures a distance in axial coordinates", () => {
    expect(hexLength({ x: 2, y: -1 })).toBe(2);
    expect(hexLength({ x: 1, y: 1 })).toBe(2);
    expect(hexLength({ x: -3, y: 3 })).toBe(3);
    // Une ligne plus bas et une colonne plus loin : deux pas, pas un.
    expect(grid.distance({ x: 3, y: 2 }, { x: 4, y: 3 })).toBe(2);
    expect(grid.distance({ x: 0, y: 0 }, { x: 0, y: 4 })).toBe(4);
    expect(grid.distance({ x: 0, y: 0 }, { x: 6, y: 0 })).toBe(6);
  });

  it("covers a hexagon of cells around a cell", () => {
    expect(withinRange(3, 2, 0)).toHaveLength(1);
    expect(withinRange(3, 2, 1)).toHaveLength(7);
    expect(withinRange(3, 2, 2)).toHaveLength(19);
  });

  it("turns east into south-east, then round the six directions", () => {
    const east = { x: 1, y: 0 };
    const from = { x: 3, y: 2 };
    expect(
      grid.rotations.map((rotation) =>
        grid.translate(from, grid.rotateOffset(east, rotation)),
      ),
    ).toEqual([
      { x: 4, y: 2 }, // est
      { x: 3, y: 3 }, // sud-est
      { x: 2, y: 3 }, // sud-ouest
      { x: 2, y: 2 }, // ouest
      { x: 2, y: 1 }, // nord-ouest
      { x: 3, y: 1 }, // nord-est
    ]);
  });
});
