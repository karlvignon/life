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

  return Object.freeze({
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

    distance(a: Readonly<CellOffset>, b: Readonly<CellOffset>): number {
      const from = toAxial(a);
      const to = toAxial(b);
      return hexLength({ x: to.x - from.x, y: to.y - from.y });
    },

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
}
