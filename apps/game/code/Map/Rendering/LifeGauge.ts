/** Part de luminosité conservée par la couleur de la vie perdue. */
const SPENT_LIFE_BRIGHTNESS = 0.45;

/**
 * Hauteur en pixels de la partie vive d'une case. Une cellule blessée montre
 * toujours au moins un pixel de vie perdue, et une cellule vivante au moins
 * un pixel de vie restante.
 */
export function lifeGaugeHeight(cellSize: number, lifeRatio: number): number {
  if (!(lifeRatio > 0)) return 0;
  if (lifeRatio >= 1) return cellSize;
  return Math.min(cellSize - 1, Math.max(1, Math.round(cellSize * lifeRatio)));
}

/** Variante assombrie d'une couleur, affichée derrière la vie restante. */
export function spentLifeColor(color: number): number {
  const red = Math.round(((color >> 16) & 0xff) * SPENT_LIFE_BRIGHTNESS);
  const green = Math.round(((color >> 8) & 0xff) * SPENT_LIFE_BRIGHTNESS);
  const blue = Math.round((color & 0xff) * SPENT_LIFE_BRIGHTNESS);
  return (red << 16) | (green << 8) | blue;
}
