/**
 * Couleurs de la carte en volume. Celles des plantes et des équipes viennent
 * du contenu du jeu ; ne sont ici que celles du décor.
 */

/** Une dalle : gris bleuté foncé. */
export const SLAB_COLOR = 0x3d4c62;
/** Une dalle à portée de semis : blanc cassé. */
export const SLAB_IN_RANGE_COLOR = 0xf1eee4;
/** Teinte que prend la dalle survolée, et sa part dans le mélange. */
export const SLAB_HOVER_COLOR = 0x5fe38d;
export const SLAB_HOVER_MIX = 0.5;
/** Éclat d'une dalle que le rendu vient de réécrire (diagnostic). */
export const SLAB_FLASH_COLOR = 0xff3df2;
/** Opacité du fond sombre d'un score de diagnostic. */
export const SCORE_LABEL_BACKGROUND_OPACITY = 0.55;
/** Tronc et branches d'un arbre fait : prune. */
export const TREE_TRUNK_COLOR = 0x6a4a63;
/** Tige d'une jeune pousse d'arbre : vert tendre. */
export const TREE_SPROUT_COLOR = 0x8fd46f;
/** Pied d'un champignon : crème. */
export const MUSHROOM_STEM_COLOR = 0xf4ead9;
/** Collerette du pied : crème plus sombre. */
export const MUSHROOM_SKIRT_COLOR = 0xe6d6c4;
/** Lamelles, sous le chapeau : turquoise. */
export const MUSHROOM_GILLS_COLOR = 0x5fd9c6;
/** Taches du chapeau : blanc cassé. */
export const MUSHROOM_SPOT_COLOR = 0xfff4dc;
/**
 * Part de blanc dans le chapeau d'un champignon qui sort de terre : il est
 * pâle, puis prend sa couleur en s'ouvrant.
 */
export const MUSHROOM_YOUNG_CAP_PALENESS = 0.6;
/** Tige d'une fleur : vert. */
export const FLOWER_STEM_COLOR = 0x57b86b;
/** Sépales, à la base du bouton : vert clair. */
export const FLOWER_SEPAL_COLOR = 0x6cc76f;
/** Feuilles de la tige, l'une claire, l'autre sombre : vert d'eau. */
export const FLOWER_LEAF_COLOR = 0x1faa7c;
export const FLOWER_DARK_LEAF_COLOR = 0x178a72;
/** Cœur de la fleur : jaune. */
export const FLOWER_HEART_COLOR = 0xffcf4d;
/** Pétales d'un bouton fermé : le blanc jaune d'une endive. */
export const FLOWER_BUD_COLOR = 0xf3efc4;
/**
 * Part de la couleur du bouton dans les pétales d'une fleur fermée : ils
 * sont pâles, puis prennent leur couleur en s'ouvrant.
 */
export const FLOWER_YOUNG_PETAL_PALENESS = 0.7;
/** Un arbre sacré que personne ne tient : clair. */
export const NEUTRAL_FIXTURE_COLOR = 0xf2ead3;
/** Fond d'une barre de vie : la vie perdue. */
export const LIFE_BAR_TRACK_COLOR = 0x0a1013;
/** Barre de vie d'une plante sans équipe. */
export const LIFE_BAR_NEUTRAL_COLOR = 0xcbd5e1;
/** Icône d'une pastille de comportement ; le disque a sa propre couleur. */
export const BEHAVIOR_BADGE_INK_COLOR = 0xffffff;
