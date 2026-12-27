import type { GridKind } from "@/shared/content/map/grid";
import type { CardCreatorCellView } from "@/client/code/Cards/Utilities/presentCardCreator";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import {
  offsetsExtent,
  type DisplayRect,
} from "@/client/code/Core/Display/MapDisplay";
import { toSvgPoints } from "./svg-points";

/** Retrait de chaque bord d'une case, en part de sa taille : le joint. */
const TILE_INSET = 0.05;

/** Une case de la grille de création, prête à dessiner (unité : une case). */
export interface CreatorTile {
  readonly x: number;
  readonly y: number;
  /** Sommets du contour, pour l'attribut `points` d'un polygone. */
  readonly points: string;
  readonly centerX: number;
  readonly centerY: number;
  /** La cellule posée sur la case ; `null` : la case est vide. */
  readonly cell: Readonly<CardCreatorCellView> | null;
}

export interface CreatorGridLayout {
  /** Cadre qui contient toute la grille, au plus juste. */
  readonly viewBox: DisplayRect;
  /** Toutes les cases de la grille, ligne par ligne. */
  readonly tiles: ReadonlyArray<CreatorTile>;
}

/**
 * Dispose la grille du créateur de carte comme la carte de la partie : chaque
 * case est là où son décalage la mène (`MapDisplay`), avec la forme de la
 * grille. Un dessin vaut pour ce type de grille.
 */
export function layoutCreatorGrid(
  gridKind: GridKind,
  gridSize: number,
  cells: ReadonlyArray<Readonly<CardCreatorCellView>>,
): CreatorGridLayout {
  const display = createMapDisplay(gridKind, 1);
  const placed = new Map(cells.map((cell) => [`${cell.x}:${cell.y}`, cell]));
  const offsets: { x: number; y: number }[] = [];
  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) offsets.push({ x, y });
  }
  return {
    viewBox: offsetsExtent(display, offsets),
    tiles: offsets.map(({ x, y }) => {
      const center = display.offsetVector({ x, y });
      return {
        x,
        y,
        points: toSvgPoints(display.outline(center.x, center.y, TILE_INSET)),
        centerX: center.x,
        centerY: center.y,
        cell: placed.get(`${x}:${y}`) ?? null,
      };
    }),
  };
}
