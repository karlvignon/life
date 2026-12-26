/**
 * Temps que met la jauge à rattraper environ 63 % de son écart avec la
 * stamina réelle. Seul réglage de la fluidité de la jauge.
 */
export const STAMINA_EASING_MS = 150;

/** Écart, en part du maximum, sous lequel la jauge se pose sur la valeur. */
const SETTLE_RATIO = 0.001;

/**
 * Stamina à afficher une frame plus tard : la valeur affichée glisse vers la
 * valeur réelle, d'une part de l'écart qui ne dépend que du temps écoulé,
 * pas du nombre de frames. Sans valeur affichée, ou une fois assez près,
 * elle se pose sur la valeur réelle.
 */
export function easeStamina(
  displayed: number,
  target: number,
  maximum: number,
  dtMs: number,
): number {
  if (!Number.isFinite(displayed)) return target;
  const gap = target - displayed;
  if (Math.abs(gap) <= maximum * SETTLE_RATIO) return target;
  if (!(dtMs > 0)) return displayed;
  return displayed + gap * (1 - Math.exp(-dtMs / STAMINA_EASING_MS));
}
