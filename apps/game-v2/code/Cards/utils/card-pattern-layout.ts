import type { CardPatternViewData } from "@/client/code/Cards/Utilities/presentCard";
import type { PowerMarkView } from "@/client/code/Cards/Utilities/presentPowerMarks";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import {
  offsetsExtent,
  type DisplayRect,
} from "@/client/code/Core/Display/MapDisplay";
import type { Message } from "@/client/code/Core/I18n/Message";
import { toSvgPoints } from "./svg-points";

/**
 * Hauteur minimale du cadre, en cases : un petit motif ne s'y agrandit pas
 * au-delà, ses cases gardent une taille lisible et comparable d'une carte à
 * l'autre.
 */
export const PATTERN_MIN_ROWS = 4;
/** Retrait de chaque bord d'une case, en part de sa taille : le joint. */
const CELL_INSET = 0.06;

export interface PatternCellShape {
  /** Sommets du contour, tels que les lit l'attribut `points` d'un polygone. */
  readonly points: string;
  /** Couleur de l'essence posée ; `null` : la case du cadre est vide. */
  readonly color: number | null;
}

export interface PatternAnnotationShape {
  readonly x: number;
  readonly y: number;
  readonly label: Message;
  /** Pouvoirs à montrer par leur icône ; vide : c'est `label` qui s'affiche. */
  readonly powers: ReadonlyArray<PowerMarkView>;
}

/** Le motif d'une carte, prêt à dessiner dans un SVG (unité : une case). */
export interface PatternLayout {
  /** Cadre à montrer : le motif centré, jamais plus serré que le minimum. */
  readonly viewBox: DisplayRect;
  readonly cells: ReadonlyArray<PatternCellShape>;
  readonly annotations: ReadonlyArray<PatternAnnotationShape>;
}

/**
 * Dispose le motif d'une carte comme il se posera sur la carte : chaque case
 * du cadre est dessinée là où son décalage la mène (`MapDisplay`), avec la
 * forme de la grille. Le cadre d'un motif hexagonal est donc penché.
 *
 * `aspectRatio` : largeur du cadre d'affichage divisée par sa hauteur.
 */
export function layoutCardPattern(
  { gridKind, bounds, cells, annotations }: CardPatternViewData,
  aspectRatio: number,
): PatternLayout {
  const display = createMapDisplay(gridKind, 1);
  const colors = new Map(cells.map(({ x, y, color }) => [`${x}:${y}`, color]));
  const offsets: { x: number; y: number }[] = [];
  for (let y = 0; y < bounds.height; y += 1) {
    for (let x = 0; x < bounds.width; x += 1) offsets.push({ x, y });
  }
  const extent = offsetsExtent(display, offsets);
  const height = Math.max(
    extent.height,
    PATTERN_MIN_ROWS,
    extent.width / aspectRatio,
  );
  const width = height * aspectRatio;

  return {
    viewBox: {
      x: extent.x + (extent.width - width) / 2,
      y: extent.y + (extent.height - height) / 2,
      width,
      height,
    },
    cells: offsets.map((offset) => {
      const center = display.offsetVector(offset);
      return {
        points: toSvgPoints(display.outline(center.x, center.y, CELL_INSET)),
        color: colors.get(`${offset.x}:${offset.y}`) ?? null,
      };
    }),
    annotations: annotations.map(({ x, y, label, powers }) => ({
      ...display.offsetVector({ x, y }),
      label,
      powers,
    })),
  };
}
