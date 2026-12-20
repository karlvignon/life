import { defineResource } from "../../Core/ECS/ComponentType";

/** Placement de la grille à l'écran, en pixels. */
export interface MapViewport {
  readonly cellSize: number;
  originX: number;
  originY: number;
}

export const MapViewportResource = defineResource<MapViewport>("map.viewport");
