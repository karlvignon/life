import {
  isInBounds,
  packIndex,
  unpackIndex,
  type CellIndex,
  type CellOffset,
  type CellRotation,
  type GridBounds,
  type GridShape,
  type MapGrid,
} from "./grid";
import { findAStarPath } from "./pathfinding";

/**
 * Grille de cases carrées : une position et un décalage ont le même repère
 * (colonne, ligne), et un décalage s'ajoute coordonnée par coordonnée.
 *
 * « Devant » est le nord, et les cases « à côté » sont le nord, l'est, le sud
 * et l'ouest : une diagonale est une voisine, mais n'est pas à côté.
 */

/** Orientations d'une cellule ou d'un motif, dans le sens horaire. */
export const CELL_ROTATIONS: ReadonlyArray<CellRotation> = Object.freeze<
  CellRotation[]
>([0, 90, 180, 270]);

/**
 * Les voisines d'une case, côtés et diagonales, ligne par ligne. L'ordre
 * compte : c'est celui dans lequel les effets qui les visent s'appliquent.
 */
export const MOORE_NEIGHBOR_OFFSETS: ReadonlyArray<Readonly<CellOffset>> =
  Object.freeze(
    [
      { x: -1, y: -1 },
      { x: 0, y: -1 },
      { x: 1, y: -1 },
      { x: -1, y: 0 },
      { x: 1, y: 0 },
      { x: -1, y: 1 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ].map((offset) => Object.freeze(offset)),
  );

/** Nombre de voisines d'une case qui n'est pas au bord de la grille. */
export const FULL_NEIGHBORHOOD_SIZE = MOORE_NEIGHBOR_OFFSETS.length;

/**
 * Distance entre deux cases, en pas d'une case à sa voisine : un pas en
 * diagonale compte pour un.
 */
export function squareDistance(
  a: Readonly<CellOffset>,
  b: Readonly<CellOffset>,
): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Décalage après rotation horaire de `degrees` (multiple de 90). */
export function rotateSquareOffset(
  offset: Readonly<CellOffset>,
  degrees: number,
): CellOffset {
  switch (((degrees % 360) + 360) % 360) {
    // `0 - n` et non `-n` : l'opposé de 0 reste 0, jamais -0.
    case 90:
      return { x: 0 - offset.y, y: offset.x };
    case 180:
      return { x: 0 - offset.x, y: 0 - offset.y };
    case 270:
      return { x: offset.y, y: 0 - offset.x };
    default:
      return { x: offset.x, y: offset.y };
  }
}

/** Longueur d'un décalage en pas de côté à côté : une diagonale en vaut deux. */
export function squareStepLength(offset: Readonly<CellOffset>): number {
  return Math.abs(offset.x) + Math.abs(offset.y);
}

/**
 * Ligne droite de l'origine à `offset`, par les côtés : chaque pas avance
 * d'une colonne ou d'une ligne, jamais des deux.
 *
 * Au pas `t`, la ligne a avancé de `t × |x| / longueur` colonnes, arrondi au
 * plus proche, et du reste en lignes. Tout se calcule en entiers : la même
 * pente donne la même ligne, à n'importe quelle longueur.
 */
export function squareStraightLine(offset: Readonly<CellOffset>): CellOffset[] {
  const columns = Math.abs(offset.x);
  const length = squareStepLength(offset);
  const stepX = Math.sign(offset.x);
  const stepY = Math.sign(offset.y);
  const line: CellOffset[] = [];
  for (let step = 0; step <= length; step++) {
    // Arrondi au plus proche de step × columns / length, moitié vers le haut.
    const across =
      length === 0
        ? 0
        : Math.floor((2 * step * columns + length) / (2 * length));
    // `+ 0` : un pas nul reste 0, jamais -0.
    line.push({ x: across * stepX + 0, y: (step - across) * stepY + 0 });
  }
  return line;
}

/** Le nord : la case au-dessus, « devant » une cellule non tournée. */
const NORTH: Readonly<CellOffset> = Object.freeze({ x: 0, y: -1 });

/**
 * Les voisines directes d'une case : nord, est, sud, ouest. Une case en
 * diagonale n'en fait pas partie.
 */
export const CROSS_NEIGHBOR_OFFSETS: ReadonlyArray<Readonly<CellOffset>> =
  Object.freeze(
    [NORTH, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }].map((offset) =>
      Object.freeze(offset),
    ),
  );

/** La forme des cases carrées. */
export const SQUARE_SHAPE: GridShape<CellRotation> = Object.freeze({
  kind: "square" as const,
  rotations: CELL_ROTATIONS,
  neighborOffsets: MOORE_NEIGHBOR_OFFSETS,
  adjacentOffsets: CROSS_NEIGHBOR_OFFSETS,
  forward: NORTH,
  offsetLength: (offset: Readonly<CellOffset>) =>
    Math.max(Math.abs(offset.x), Math.abs(offset.y)),
  stepLength: squareStepLength,
  straightLine: squareStraightLine,
  rotateOffset: rotateSquareOffset,
});

/** Grille de cases carrées de `bounds`. */
export function squareGrid(bounds: GridBounds): MapGrid<CellRotation> {
  const { width, height } = bounds;
  const grid: GridBounds = { width, height };
  const self: MapGrid<CellRotation> = Object.freeze({
    ...SQUARE_SHAPE,
    width,
    height,

    contains: (x: number, y: number) => isInBounds(x, y, grid),
    indexOf: (x: number, y: number) => packIndex(x, y, width),
    positionOf: (index: CellIndex) => unpackIndex(index, width),

    translate: (
      position: Readonly<CellOffset>,
      offset: Readonly<CellOffset>,
    ) => ({
      x: position.x + offset.x,
      y: position.y + offset.y,
    }),

    forEachNeighborIndex(
      index: CellIndex,
      visitor: (neighborIndex: CellIndex) => void,
    ): void {
      const { x, y } = unpackIndex(index, width);
      for (const offset of MOORE_NEIGHBOR_OFFSETS) {
        const neighborX = x + offset.x;
        const neighborY = y + offset.y;
        if (isInBounds(neighborX, neighborY, grid)) {
          visitor(packIndex(neighborX, neighborY, width));
        }
      }
    },

    distance: squareDistance,

    offsetBetween: (from: Readonly<CellOffset>, to: Readonly<CellOffset>) => ({
      x: to.x - from.x,
      y: to.y - from.y,
    }),

    findStraightPath: (from: Readonly<CellOffset>, to: Readonly<CellOffset>) =>
      squareStraightLine({ x: to.x - from.x, y: to.y - from.y }).map(
        (offset) => ({ x: from.x + offset.x, y: from.y + offset.y }),
      ),

    findContourningPath: (
      from: Readonly<CellOffset>,
      to: Readonly<CellOffset>,
      isBlocked: (index: CellIndex) => boolean,
    ) => findAStarPath(self, from, to, isBlocked),

    forEachIndexWithinRange(
      x: number,
      y: number,
      range: number,
      visitor: (index: CellIndex) => void,
    ): void {
      const minX = Math.max(0, x - range);
      const maxX = Math.min(width - 1, x + range);
      const minY = Math.max(0, y - range);
      const maxY = Math.min(height - 1, y + range);
      for (let row = minY; row <= maxY; row++) {
        for (let column = minX; column <= maxX; column++) {
          visitor(packIndex(column, row, width));
        }
      }
    },
  });
  return self;
}
