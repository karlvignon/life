/** Identifiant stable d'une définition d'essence, partagé entre les features. */
export type EssenceId = string;

/**
 * Reproductibilité de départ d'une pousse de champignon. Valeur d'équilibrage
 * citée par le texte de sa carte : elle se change ici, une seule fois.
 */
export const MUSHROOM_SPROUT_REPRODUCTION_POINTS = 7;

/**
 * Vie d'une cellule de chaque famille : celle qu'elle a en naissant, et son
 * maximum. Une famille absente a `DEFAULT_LIFE`.
 */
export const DEFAULT_LIFE = 100;
export const FAMILY_LIFE: Readonly<Record<string, number>> = Object.freeze({
  mushroom: 25,
  flora: 50,
  tree: 80,
});
