import { isInBounds, type GridBounds } from "../Types/Grid.type";
import type { MapViewport } from "../Resources/MapViewport.resource";

/** Convertit une position écran en case de grille, ou null hors grille. */
export function screenToGrid(
  viewport: Readonly<MapViewport>,
  grid: GridBounds,
  screenX: number,
  screenY: number,
): { x: number; y: number } | null {
  const { x, y } = viewport.display.cellAt(
    (screenX - viewport.originX) / viewport.scale,
    (screenY - viewport.originY) / viewport.scale,
  );
  return isInBounds(x, y, grid) ? { x, y } : null;
}
