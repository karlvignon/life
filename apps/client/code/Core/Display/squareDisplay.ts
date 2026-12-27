import type { CellOffset, GridBounds } from "@/shared/content/map/grid";
import { SQUARE_SHAPE } from "@/shared/content/map/squareGrid";
import {
  normalize,
  type DisplayPath,
  type DisplayRect,
  type MapDisplay,
} from "./MapDisplay";

/**
 * Affichage d'une carte de cases carrées de `cellSize` pixels de côté : la
 * case (x, y) occupe le carré dont le coin haut-gauche est à
 * (x × cellSize, y × cellSize).
 */
export function squareDisplay(cellSize: number): MapDisplay {
  const half = cellSize / 2;

  const cellsRect = (
    x: number,
    y: number,
    columns: number,
    rows: number,
  ): DisplayRect => ({
    x: x * cellSize,
    y: y * cellSize,
    width: Math.max(0, columns) * cellSize,
    height: Math.max(0, rows) * cellSize,
  });

  const offsetVector = (offset: Readonly<CellOffset>) => ({
    x: offset.x * cellSize,
    y: offset.y * cellSize,
  });

  return Object.freeze({
    kind: "square" as const,
    cellSize,
    pitch: Object.freeze({ x: cellSize, y: cellSize }),

    cellCenter: (x: number, y: number) => ({
      x: x * cellSize + half,
      y: y * cellSize + half,
    }),

    offsetVector,

    cellAt: (worldX: number, worldY: number) => ({
      x: Math.floor(worldX / cellSize),
      y: Math.floor(worldY / cellSize),
    }),

    outline(centerX: number, centerY: number, inset = 0): DisplayPath {
      const reach = half - inset;
      return rectangle(
        centerX - reach,
        centerY - reach,
        centerX + reach,
        centerY + reach,
      );
    },

    cellOutline(x: number, y: number, inset = 0): DisplayPath {
      // Depuis le coin de la case, pas depuis son centre : des pixels
      // entiers quand la taille et la marge le sont.
      const left = x * cellSize + inset;
      const top = y * cellSize + inset;
      const size = cellSize - inset * 2;
      return rectangle(left, top, left + size, top + size);
    },

    cellsRect,

    mapSize: ({ width, height }: GridBounds) => ({
      width: width * cellSize,
      height: height * cellSize,
    }),

    mapFill({ width, height }: GridBounds): DisplayPath[] {
      if (width <= 0 || height <= 0) return [];
      return [rectangle(0, 0, width * cellSize, height * cellSize)];
    },

    // Une ligne par colonne et par ligne : le coût suit leur nombre, pas le
    // nombre de cases.
    gridLines({ width, height }: GridBounds): DisplayPath[] {
      if (width <= 0 || height <= 0) return [];
      const right = width * cellSize;
      const bottom = height * cellSize;
      const lines: DisplayPath[] = [];
      for (let x = 0; x <= width; x++) {
        lines.push([x * cellSize, 0, x * cellSize, bottom]);
      }
      for (let y = 0; y <= height; y++) {
        lines.push([0, y * cellSize, right, y * cellSize]);
      }
      return lines;
    },

    forwardVector: (rotation: number) =>
      normalize(
        offsetVector(SQUARE_SHAPE.rotateOffset(SQUARE_SHAPE.forward, rotation)),
      ),
  });
}

function rectangle(
  left: number,
  top: number,
  right: number,
  bottom: number,
): DisplayPath {
  return [left, top, right, top, right, bottom, left, bottom];
}
