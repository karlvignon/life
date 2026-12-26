/** Temps que met le panneau à s'ouvrir ou à se fermer en entier. */
export const PANEL_FOLD_MS = 220;

/**
 * Avancement du pliage une frame plus tard, entre 0 (fermé) et 1 (ouvert).
 * Il avance à vitesse constante vers l'état demandé, du temps écoulé et non
 * du nombre de frames : un demi-tour en cours de route repart d'où il en
 * est. Sans avancement connu, il se pose sur l'état demandé.
 */
export function advanceFold(
  progress: number,
  open: boolean,
  dtMs: number,
): number {
  if (!Number.isFinite(progress)) return open ? 1 : 0;
  if (!(dtMs > 0)) return progress;
  const step = dtMs / PANEL_FOLD_MS;
  return open ? Math.min(1, progress + step) : Math.max(0, progress - step);
}

/**
 * Part du panneau dépliée pour cet avancement : départ et arrivée en
 * douceur (cubique), au lieu d'un mouvement à vitesse constante.
 */
export function foldAmount(progress: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  return clamped < 0.5 ? 4 * clamped ** 3 : 1 - (-2 * clamped + 2) ** 3 / 2;
}
