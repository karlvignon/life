import type { MapDisplay } from "../../Core/Display/MapDisplay";
import { defineResource } from "../../Core/ECS/ComponentType";

/** Placement de la carte à l'écran, dérivé de la caméra à chaque frame. */
export interface MapViewport {
  /** Taille d'une case en pixels à l'échelle 1 (`MapDisplay.cellSize`). */
  readonly cellSize: number;
  /**
   * Forme et place des cases, à l'échelle 1, dans le repère de la carte :
   * celui de la grille de la partie (cases carrées ou hexagonales).
   */
  readonly display: MapDisplay;
  /** Échelle d'affichage : un pixel de la carte en occupe `scale` à l'écran. */
  scale: number;
  /** Position écran du coin haut-gauche de la carte, en pixels. */
  originX: number;
  originY: number;
}

export const MapViewportResource = defineResource<MapViewport>("map.viewport");
