import type { GridBounds } from "../Types/Grid.type";
import type { MapViewport } from "../Resources/MapViewport.resource";

/** Convertit une position écran en case de grille, ou null hors grille. */
export function screenToGrid(
  viewport: Readonly<MapViewport>,
  grid: GridBounds,
  screenX: number,
  screenY: number,
): { x: number; y: number } | null {
  const x = Math.floor((screenX - viewport.originX) / viewport.cellSize);
  const y = Math.floor((screenY - viewport.originY) / viewport.cellSize);
  return x >= 0 && y >= 0 && x < grid.width && y < grid.height
    ? { x, y }
    : null;
}
