/** Côté du carré central, en part du côté du carré de la cellule. */
const CORE_RATIO = 0.75;

/**
 * Marge en pixels entre le bord d'une cellule adverse et son carré central.
 * Le centre reste concentrique et laisse toujours voir au moins un pixel de
 * la couleur d'équipe ; null quand la cellule est trop petite pour en porter
 * un.
 */
export function coreInset(size: number): number | null {
  const inset = Math.max(1, Math.round((size * (1 - CORE_RATIO)) / 2));
  return size - inset * 2 >= 1 ? inset : null;
}
