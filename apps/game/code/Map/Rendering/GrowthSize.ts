/**
 * Marge en pixels, de chaque côté, autour du carré d'une cellule qui pousse :
 * le carré reste centré dans sa case et grossit jusqu'à la remplir. Une
 * cellule en pousse montre toujours au moins un pixel, et garde au moins un
 * pixel de marge tant qu'elle n'est pas adulte.
 */
export function growthInset(cellSize: number, growthRatio: number): number {
  if (!(growthRatio < 1)) return 0;
  const largestInset = Math.floor((cellSize - 1) / 2);
  if (largestInset < 1) return 0;
  const inset = Math.round((cellSize * (1 - Math.max(0, growthRatio))) / 2);
  return Math.min(largestInset, Math.max(1, inset));
}
