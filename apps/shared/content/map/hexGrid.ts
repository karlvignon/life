import {
  isInBounds,
  packIndex,
  unpackIndex,
  type CellIndex,
  type CellOffset,
  type GridBounds,
  type GridShape,
  type HexRotation,
  type MapGrid,
} from "./grid";
import { findAStarPath } from "./pathfinding";

/**
 * Grille de cases hexagonales, pointe en haut, rangées en lignes : une ligne
 * impaire est décalée d'une demi-case vers la droite. C'est la disposition du
 * tutoriel de Catlike Coding (Hex Map, partie 1), dont viennent le rangement
 * et les coordonnées axiales.
 *
 * Deux repères :
 *
 * - une **position** est une colonne et une ligne (`x`, `y`), comme dans
 *   toute grille : c'est elle que portent les cellules et les index ;
 * - un **décalage** est en coordonnées axiales : `x` suit l'axe est, `y`
 *   l'axe sud-est. Dans ce repère, le même décalage mène à la même voisine
 *   depuis n'importe quelle case, ce qui n'est pas vrai en colonnes et
 *   lignes, où la voisine du sud-est change de colonne selon la ligne.
 *
 * « Horaire », « est » et « sud » se lisent sur l'écran, où `y` grandit vers
 * le bas.
 *
 * Une case n'a pas de voisine juste au-dessus : « devant » est le nord-est.
 * Ses six voisines partagent toutes un bord avec elle : elles sont toutes
 * « à côté ».
 */

export type { HexRotation };

/** Angle entre deux orientations voisines. */
const ROTATION_STEP_DEGREES = 60;

export const HEX_ROTATIONS: ReadonlyArray<HexRotation> = Object.freeze<
  HexRotation[]
>([0, 60, 120, 180, 240, 300]);

/**
 * Les six voisines d'une case, ligne par ligne : nord-ouest, nord-est, ouest,
 * est, sud-ouest, sud-est.
 */
export const HEX_NEIGHBOR_OFFSETS: ReadonlyArray<Readonly<CellOffset>> =
  Object.freeze(
    [
      { x: 0, y: -1 },
      { x: 1, y: -1 },
      { x: -1, y: 0 },
      { x: 1, y: 0 },
      { x: -1, y: 1 },
      { x: 0, y: 1 },
    ].map((offset) => Object.freeze(offset)),
  );

/** Coordonnées axiales d'une position. */
export function toAxial(position: Readonly<CellOffset>): CellOffset {
  return { x: position.x - Math.floor(position.y / 2), y: position.y };
}

/** Position d'une case donnée par ses coordonnées axiales. */
export function fromAxial(axial: Readonly<CellOffset>): CellOffset {
  return { x: axial.x + Math.floor(axial.y / 2), y: axial.y };
}

/** Longueur d'un décalage, en pas d'une case à sa voisine. */
export function hexLength(offset: Readonly<CellOffset>): number {
  return Math.max(
    Math.abs(offset.x),
    Math.abs(offset.y),
    Math.abs(offset.x + offset.y),
  );
}

/**
 * Ce qui départage un point à égale distance de deux cases : il penche
 * toujours du même côté, quelle que soit la ligne. Assez petit pour ne
 * déplacer aucun autre point, assez grand pour l'emporter sur l'arrondi des
 * nombres à virgule.
 */
const TIE_NUDGE = Object.freeze({ x: 1e-6, y: 2e-6 });

/** La case qui contient un point donné en coordonnées axiales à virgule. */
function roundAxial(x: number, y: number): CellOffset {
  // En coordonnées cube, les trois axes somment à zéro : celui qui s'écarte
  // le plus de son arrondi est recalculé depuis les deux autres.
  const z = -x - y;
  let column = Math.round(x);
  let row = Math.round(y);
  const depth = Math.round(z);
  const columnGap = Math.abs(column - x);
  const rowGap = Math.abs(row - y);
  const depthGap = Math.abs(depth - z);
  if (columnGap > rowGap && columnGap > depthGap) column = -row - depth;
  else if (rowGap > depthGap) row = -column - depth;
  return { x: column + 0, y: row + 0 };
}

/**
 * Ligne droite de l'origine à `offset` : les cases que traverse le segment
 * qui joint leurs centres, une par pas. Chaque point du segment est pris à
 * intervalle régulier, puis ramené à la case qui le contient.
 */
export function hexStraightLine(offset: Readonly<CellOffset>): CellOffset[] {
  const length = hexLength(offset);
  const line: CellOffset[] = [];
  for (let step = 0; step <= length; step++) {
    const along = length === 0 ? 0 : step / length;
    line.push(
      roundAxial(
        offset.x * along + TIE_NUDGE.x,
        offset.y * along + TIE_NUDGE.y,
      ),
    );
  }
  return line;
}

/** Décalage après rotation horaire de `degrees` (multiple de 60). */
export function rotateHexOffset(
  offset: Readonly<CellOffset>,
  degrees: number,
): CellOffset {
  const turn = ((degrees % 360) + 360) % 360;
  let { x, y } = offset;
  if (turn % ROTATION_STEP_DEGREES !== 0) return { x, y };
  for (let step = 0; step < turn / ROTATION_STEP_DEGREES; step++) {
    // Un sixième de tour : l'est va au sud-est, le sud-est au sud-ouest.
    [x, y] = [-y, x + y];
  }
  return { x: x + 0, y: y + 0 };
}

/** Le nord-est : la case en haut à droite, « devant » une cellule non tournée. */
const NORTH_EAST: Readonly<CellOffset> = Object.freeze({ x: 1, y: -1 });

/**
 * Les six voisines, dans le sens horaire depuis le nord-est. Toutes
 * partagent un bord avec la case : elles sont toutes « à côté ».
 */
export const HEX_ADJACENT_OFFSETS: ReadonlyArray<Readonly<CellOffset>> =
  Object.freeze(
    HEX_ROTATIONS.map((rotation) =>
      Object.freeze(rotateHexOffset(NORTH_EAST, rotation)),
    ),
  );

/** La forme des cases hexagonales. */
export const HEX_SHAPE: GridShape<HexRotation> = Object.freeze({
  kind: "hex" as const,
  rotations: HEX_ROTATIONS,
  neighborOffsets: HEX_NEIGHBOR_OFFSETS,
  adjacentOffsets: HEX_ADJACENT_OFFSETS,
  forward: NORTH_EAST,
  offsetLength: hexLength,
  // Les six voisines sont toutes « à côté » : un pas de chemin est un pas.
  stepLength: hexLength,
  straightLine: hexStraightLine,
  rotateOffset: rotateHexOffset,
});

/** Grille de cases hexagonales de `bounds`. */
export function hexGrid(bounds: GridBounds): MapGrid<HexRotation> {
  const { width, height } = bounds;
  const grid: GridBounds = { width, height };

  const translate = (
    position: Readonly<CellOffset>,
    offset: Readonly<CellOffset>,
  ): CellOffset => {
    const axial = toAxial(position);
    return fromAxial({ x: axial.x + offset.x, y: axial.y + offset.y });
  };

  const offsetBetween = (
    from: Readonly<CellOffset>,
    to: Readonly<CellOffset>,
  ): CellOffset => {
    const start = toAxial(from);
    const end = toAxial(to);
    return { x: end.x - start.x, y: end.y - start.y };
  };

  const self: MapGrid<HexRotation> = Object.freeze({
    ...HEX_SHAPE,
    width,
    height,

    contains: (x: number, y: number) => isInBounds(x, y, grid),
    indexOf: (x: number, y: number) => packIndex(x, y, width),
    positionOf: (index: CellIndex) => unpackIndex(index, width),

    translate,

    forEachNeighborIndex(
      index: CellIndex,
      visitor: (neighborIndex: CellIndex) => void,
    ): void {
      const position = unpackIndex(index, width);
      for (const offset of HEX_NEIGHBOR_OFFSETS) {
        const neighbor = translate(position, offset);
        if (isInBounds(neighbor.x, neighbor.y, grid)) {
          visitor(packIndex(neighbor.x, neighbor.y, width));
        }
      }
    },

    distance: (a: Readonly<CellOffset>, b: Readonly<CellOffset>) =>
      hexLength(offsetBetween(a, b)),

    offsetBetween,

    findStraightPath: (from: Readonly<CellOffset>, to: Readonly<CellOffset>) =>
      hexStraightLine(offsetBetween(from, to)).map((offset) =>
        translate(from, offset),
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
      const center = toAxial({ x, y });
      const minRow = Math.max(0, y - range);
      const maxRow = Math.min(height - 1, y + range);
      for (let row = minRow; row <= maxRow; row++) {
        // Sur une ligne, les cases à portée se suivent : celles dont le
        // décalage (dx, dy) depuis le centre a une longueur de `range` au plus.
        const dy = row - center.y;
        const shift = center.x + Math.floor(row / 2);
        const minColumn = Math.max(0, shift + Math.max(-range, -range - dy));
        const maxColumn = Math.min(
          width - 1,
          shift + Math.min(range, range - dy),
        );
        for (let column = minColumn; column <= maxColumn; column++) {
          visitor(packIndex(column, row, width));
        }
      }
    },
  });
  return self;
}
