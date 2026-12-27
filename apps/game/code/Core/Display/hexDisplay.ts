import type { CellOffset, GridBounds } from "@/shared/content/map/grid";
import { HEX_SHAPE, fromAxial } from "@/shared/content/map/hexGrid";
import {
  normalize,
  type DisplayPath,
  type DisplayRect,
  type MapDisplay,
} from "./MapDisplay";

/** Rayon d'un hexagone (du centre à une pointe) pour une largeur de 1. */
const RADIUS_PER_WIDTH = 1 / Math.sqrt(3);

/**
 * Affichage d'une carte de cases hexagonales, pointe en haut, larges de
 * `cellSize` pixels (d'un bord vertical à l'autre). Même disposition que
 * `hexGrid` : les cases se rangent en lignes, une ligne impaire est décalée
 * d'une demi-case vers la droite.
 *
 * Une case est donc aussi large qu'une case carrée de même `cellSize`, un
 * peu plus haute (2 × rayon ≈ 1,15 × cellSize), et les lignes se chevauchent :
 * d'une ligne à la suivante, on descend de 1,5 × rayon ≈ 0,87 × cellSize.
 */
export function hexDisplay(cellSize: number): MapDisplay {
  const halfWidth = cellSize / 2;
  const radius = cellSize * RADIUS_PER_WIDTH;
  const rowStep = radius * 1.5;

  /** Décalage vers la droite d'une ligne : une demi-case si elle est impaire. */
  const shiftOf = (row: number): number => (isOdd(row) ? halfWidth : 0);

  const cellCenter = (x: number, y: number) => ({
    x: x * cellSize + halfWidth + shiftOf(y),
    y: y * rowStep + radius,
  });

  // En axial, `x` suit l'est et `y` le sud-est : un pas vers le sud-est
  // avance d'une demi-case vers la droite et d'une ligne vers le bas.
  const offsetVector = (offset: Readonly<CellOffset>) => ({
    x: (offset.x + offset.y / 2) * cellSize,
    y: offset.y * rowStep,
  });

  const outline = (
    centerX: number,
    centerY: number,
    inset = 0,
  ): DisplayPath => {
    // Rentrer chaque bord de `inset` réduit la demi-largeur d'autant, et le
    // rayon dans la même proportion.
    const reach = halfWidth - inset;
    const tip = reach * 2 * RADIUS_PER_WIDTH;
    return [
      centerX,
      centerY - tip,
      centerX + reach,
      centerY - tip / 2,
      centerX + reach,
      centerY + tip / 2,
      centerX,
      centerY + tip,
      centerX - reach,
      centerY + tip / 2,
      centerX - reach,
      centerY - tip / 2,
    ];
  };

  const cellsRect = (
    x: number,
    y: number,
    columns: number,
    rows: number,
  ): DisplayRect => {
    if (columns <= 0 || rows <= 0) {
      return {
        x: x * cellSize + shiftOf(y),
        y: y * rowStep,
        width: 0,
        height: 0,
      };
    }
    // Deux lignes qui se suivent : l'une est paire, l'autre impaire.
    const hasEvenRow = rows > 1 || !isOdd(y);
    const hasOddRow = rows > 1 || isOdd(y);
    const left = x * cellSize + (hasEvenRow ? 0 : halfWidth);
    const right = (x + columns) * cellSize + (hasOddRow ? halfWidth : 0);
    return {
      x: left,
      y: y * rowStep,
      width: right - left,
      height: (rows - 1) * rowStep + radius * 2,
    };
  };

  /** Bord haut (ou bas) d'une ligne : la ligne brisée qui suit ses pointes. */
  const zigzag = (row: number, width: number, side: -1 | 1): DisplayPath => {
    const centerY = row * rowStep + radius;
    const left = shiftOf(row);
    const path: DisplayPath = [];
    for (let x = 0; x < width; x++) {
      path.push(left + x * cellSize, centerY + (side * radius) / 2);
      path.push(left + x * cellSize + halfWidth, centerY + side * radius);
    }
    path.push(left + width * cellSize, centerY + (side * radius) / 2);
    return path;
  };

  return Object.freeze({
    kind: "hex" as const,
    cellSize,
    pitch: Object.freeze({ x: cellSize, y: rowStep }),

    cellCenter,
    offsetVector,

    cellAt(worldX: number, worldY: number): CellOffset {
      // Coordonnées axiales, fractionnaires, du point ; puis l'hexagone dont
      // le centre est le plus proche (arrondi en coordonnées cubiques).
      const row = (worldY - radius) / rowStep;
      const column = (worldX - halfWidth) / cellSize - row / 2;
      return fromAxial(roundAxial(column, row));
    },

    outline,

    cellOutline(x: number, y: number, inset = 0): DisplayPath {
      const center = cellCenter(x, y);
      return outline(center.x, center.y, inset);
    },

    cellsRect,

    mapSize({ width, height }: GridBounds) {
      const rect = cellsRect(0, 0, width, height);
      return { width: rect.width, height: rect.height };
    },

    // Un polygone par ligne de cases, entre son bord haut et son bord bas.
    mapFill({ width, height }: GridBounds): DisplayPath[] {
      if (width <= 0 || height <= 0) return [];
      const rows: DisplayPath[] = [];
      for (let y = 0; y < height; y++) {
        const top = zigzag(y, width, -1);
        const bottom = zigzag(y, width, 1);
        for (let index = bottom.length - 2; index >= 0; index -= 2) {
          top.push(bottom[index]!, bottom[index + 1]!);
        }
        rows.push(top);
      }
      return rows;
    },

    /**
     * Chaque bord une seule fois : par ligne, son bord haut et ses bords
     * verticaux ; le bord bas d'une ligne est le bord haut de la suivante,
     * sauf le bord qui dépasse du côté où elle n'est pas décalée, et sauf
     * pour la dernière ligne.
     */
    gridLines({ width, height }: GridBounds): DisplayPath[] {
      if (width <= 0 || height <= 0) return [];
      const lines: DisplayPath[] = [];
      for (let y = 0; y < height; y++) {
        const centerY = y * rowStep + radius;
        const left = shiftOf(y);
        lines.push(zigzag(y, width, -1));
        for (let x = 0; x <= width; x++) {
          const edgeX = left + x * cellSize;
          lines.push([
            edgeX,
            centerY - radius / 2,
            edgeX,
            centerY + radius / 2,
          ]);
        }
        if (y === height - 1) {
          lines.push(zigzag(y, width, 1));
        } else if (isOdd(y)) {
          const right = left + width * cellSize;
          lines.push([
            right - halfWidth,
            centerY + radius,
            right,
            centerY + radius / 2,
          ]);
        } else {
          lines.push([
            left,
            centerY + radius / 2,
            left + halfWidth,
            centerY + radius,
          ]);
        }
      }
      return lines;
    },

    forwardVector: (rotation: number) =>
      normalize(
        offsetVector(HEX_SHAPE.rotateOffset(HEX_SHAPE.forward, rotation)),
      ),
  });
}

function isOdd(value: number): boolean {
  return (value & 1) === 1;
}

/**
 * Hexagone le plus proche d'un point donné en coordonnées axiales
 * fractionnaires. L'arrondi se fait en coordonnées cubiques (x + y + z = 0) :
 * on arrondit les trois, puis on recalcule celle qui s'est le plus écartée.
 */
function roundAxial(x: number, y: number): CellOffset {
  const z = -x - y;
  let roundedX = Math.round(x);
  let roundedY = Math.round(y);
  const roundedZ = Math.round(z);
  const deltaX = Math.abs(roundedX - x);
  const deltaY = Math.abs(roundedY - y);
  const deltaZ = Math.abs(roundedZ - z);
  if (deltaX > deltaY && deltaX > deltaZ) {
    roundedX = -roundedY - roundedZ;
  } else if (deltaY > deltaZ) {
    roundedY = -roundedX - roundedZ;
  }
  return { x: roundedX + 0, y: roundedY + 0 };
}
