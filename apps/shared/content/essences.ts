/** Identifiant stable d'une définition d'essence, partagé entre les features. */
export type EssenceId = string;

/**
 * Reproductibilité de départ des champignons : le nombre de naissances
 * auxquelles chacun prend part. Elle se change ici, une seule fois ; seuls
 * ceux dont elle mesure la course ou la suite ont la leur, plus bas.
 */
export const MUSHROOM_REPRODUCTION_POINTS = 1;

/** Le Sprout 2 : une pousse qui court vers le waypoint de son joueur. */
export const MUSHROOM_SPROUT_2_ESSENCE_ID = "mushroom-sprout-2";

/**
 * Reproductibilité de départ d'un Sprout 2 : la longueur de sa course, une
 * naissance en coûtant un point. Valeur d'équilibrage citée par le texte de
 * sa carte : elle se change ici, une seule fois.
 */
export const MUSHROOM_SPROUT_2_REPRODUCTION_POINTS = 10;

/**
 * Cycles qu'une tête de Sprout 2 attend, depuis sa naissance, avant de faire
 * naître la suivante : sa course avance d'une case tous les autant de
 * cycles. Citée par le texte de sa carte : elle se change ici.
 */
export const MUSHROOM_SPROUT_2_BUFFER_CYCLES = 2;

/**
 * Reproductibilité de départ d'un TurningMushroom : le nombre de pas de sa
 * suite de naissances. À 1, elle n'irait jamais au-delà du premier.
 */
export const TURNING_MUSHROOM_REPRODUCTION_POINTS = 10;

/** Le Bloom : des champignons qui, assez nombreux, fleurissent. */
export const MUSHROOM_BLOOM_ESSENCE_ID = "mushroom-bloom";

/**
 * Reproductibilité de départ d'un Bloom : le nombre de floraisons auxquelles
 * il prend part, et de générations qu'il laisse. Elle se change ici.
 */
export const MUSHROOM_BLOOM_REPRODUCTION_POINTS = MUSHROOM_REPRODUCTION_POINTS;

/**
 * Blooms adultes qu'il faut autour d'une case libre pour qu'elle fleurisse.
 * Cité par le texte de sa carte : il se change ici.
 */
export const MUSHROOM_BLOOM_MINIMUM_PARENTS = 3;

/**
 * Cycles entre deux rejetons d'un arbre, comptés depuis sa taille adulte.
 * Citée par le texte de sa carte : elle se change ici.
 */
export const TREE_SAPLING_CYCLES = 60;

/**
 * Reproductibilité de départ d'un arbre : un rejeton en coûte un point, et
 * naît avec ce qu'il en reste à son parent.
 */
export const TREE_REPRODUCTION_POINTS = 1;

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
