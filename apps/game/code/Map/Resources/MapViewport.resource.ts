import { defineResource } from "../../Core/ECS/ComponentType";

/** Placement de la carte à l'écran, dérivé de la caméra à chaque frame. */
export interface MapViewport {
  /** Taille d'une case en pixels à l'échelle 1. */
  readonly cellSize: number;
  /** Échelle d'affichage : une case occupe `cellSize * scale` pixels. */
  scale: number;
  /** Position écran du coin haut-gauche de la carte, en pixels. */
  originX: number;
  originY: number;
}

export const MapViewportResource = defineResource<MapViewport>("map.viewport");
