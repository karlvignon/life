import type { GridBounds } from "../Types/Grid.type";
import type { MapViewport } from "../Resources/MapViewport.resource";

/** Convertit une position écran en case de grille, ou null hors grille. */
export function screenToGrid(
  viewport: Readonly<MapViewport>,
  grid: GridBounds,
  screenX: number,
  screenY: number,
): { x: number; y: number } | null {
  const size = viewport.cellSize * viewport.scale;
  const x = Math.floor((screenX - viewport.originX) / size);
  const y = Math.floor((screenY - viewport.originY) / size);
  return x >= 0 && y >= 0 && x < grid.width && y < grid.height
    ? { x, y }
    : null;
}
