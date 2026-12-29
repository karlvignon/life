import type { CellVisualKind } from "@/client/code/Map/Types/Render.type";
import { GLYPH_HEIGHT, GLYPH_WIDTH } from "./GlyphAtlas";

/**
 * Tailles des objets posés sur une case, en parts de la taille d'une case
 * (`MapDisplay.cellSize`). De l'arithmétique seule : la scène les applique.
 */

/** Épaisseur d'une dalle. */
export const SLAB_THICKNESS = 0.3;
/** Retrait de chaque bord d'une dalle : le joint qui les sépare. */
export const SLAB_GAP = 0.04;
/** Côté du cube d'une plante adulte. */
const PLANT_SIDE = 0.62;
/** Côté du cube d'une plante qui vient de naître. */
const PLANT_SEED_SIDE = 0.2;
/** Hauteur d'un arbre adulte de taille moyenne : il dépasse sa case. */
const TREE_HEIGHT = 1.1;
/** Hauteur d'un arbre qui vient de naître. */
const TREE_SEED_HEIGHT = 0.3;
/** Hauteur d'un champignon ouvert de taille moyenne. */
const MUSHROOM_HEIGHT = 0.62;
/** Hauteur d'un champignon qui sort de terre. */
const MUSHROOM_SEED_HEIGHT = 0.18;
/** Hauteur d'une fleur ouverte de taille moyenne. */
const FLOWER_HEIGHT = 0.85;
/** Hauteur d'un bouton qui sort de terre. */
const FLOWER_SEED_HEIGHT = 0.2;
/** Écart entre le haut d'une plante et sa barre de vie. */
const LIFE_BAR_GAP = 0.22;
export const LIFE_BAR_WIDTH = 0.7;
export const LIFE_BAR_HEIGHT = 0.1;
/**
 * Diamètre d'une pastille de comportement, et écart entre deux voisines. Son
 * icône doit se lire à la distance où la partie commence : deux tiennent sur
 * une case, au-delà elles rétrécissent.
 */
export const BEHAVIOR_BADGE_SIZE = 0.46;
const BEHAVIOR_BADGE_GAP = 0.03;
/** Écart entre le haut de la barre de vie et le bas des pastilles. */
const BEHAVIOR_BADGE_BAR_GAP = 0.05;
/** Du centre de la barre de vie à celui des pastilles, vers le haut. */
export const BEHAVIOR_BADGE_RISE =
  LIFE_BAR_HEIGHT / 2 + BEHAVIOR_BADGE_BAR_GAP + BEHAVIOR_BADGE_SIZE / 2;
/** Au-delà, les comportements d'une plante ne se liraient plus. */
export const MAXIMUM_BEHAVIOR_BADGES = 4;
/** Largeur qu'une ligne de pastilles ne dépasse pas : celle de sa case. */
const BEHAVIOR_BADGE_ROW_MAX_WIDTH = 0.96;
/** Hauteur et largeur d'un caractère d'un score de diagnostic. */
export const SCORE_GLYPH_HEIGHT = 0.3;
export const SCORE_GLYPH_WIDTH =
  (SCORE_GLYPH_HEIGHT * GLYPH_WIDTH) / GLYPH_HEIGHT;
/** Largeur qu'un score ne dépasse pas : il rétrécit pour tenir sur sa case. */
const SCORE_LABEL_MAX_WIDTH = 0.92;
/** Rayon d'un spore, et distance des trois spores au centre de la case. */
export const SPORE_RADIUS = 0.085;
export const SPORE_SPREAD = 0.2;

/** Rayon et hauteur du cône d'une fixture. */
const FIXTURE_SHAPES = {
  spawn: { radius: 0.3, height: 0.7 },
  "sacred-tree": { radius: 0.42, height: 1.5 },
} as const satisfies Record<
  Exclude<CellVisualKind, "plant">,
  { radius: number; height: number }
>;

/**
 * Côté du cube d'une plante : il grandit avec elle pendant sa pousse, jusqu'à
 * sa taille adulte.
 */
export function plantSide(cellSize: number, growthRatio: number): number {
  const grown = Math.min(1, Math.max(0, growthRatio));
  return cellSize * (PLANT_SEED_SIDE + (PLANT_SIDE - PLANT_SEED_SIDE) * grown);
}

export function fixtureShape(
  kind: Exclude<CellVisualKind, "plant">,
  cellSize: number,
): { radius: number; height: number } {
  const { radius, height } = FIXTURE_SHAPES[kind];
  return { radius: radius * cellSize, height: height * cellSize };
}

/**
 * Hauteur d'un arbre : il grandit avec lui pendant sa pousse. `stature` : sa
 * taille rapportée à celle d'un arbre moyen, propre à sa case.
 */
export function treeHeight(
  cellSize: number,
  growthRatio: number,
  stature = 1,
): number {
  return (
    cellSize *
    stature *
    grownBetween(TREE_SEED_HEIGHT, TREE_HEIGHT, growthRatio)
  );
}

/** Hauteur d'un champignon, comme celle d'un arbre : celle du plus grand. */
export function mushroomHeight(
  cellSize: number,
  growthRatio: number,
  stature = 1,
): number {
  return (
    cellSize *
    stature *
    grownBetween(MUSHROOM_SEED_HEIGHT, MUSHROOM_HEIGHT, growthRatio)
  );
}

/** Hauteur d'une fleur, comme celle d'un arbre. */
export function flowerHeight(
  cellSize: number,
  growthRatio: number,
  stature = 1,
): number {
  return (
    cellSize *
    stature *
    grownBetween(FLOWER_SEED_HEIGHT, FLOWER_HEIGHT, growthRatio)
  );
}

/** De la taille de naissance à la taille adulte, selon la pousse. */
function grownBetween(
  seed: number,
  adult: number,
  growthRatio: number,
): number {
  return seed + (adult - seed) * Math.min(1, Math.max(0, growthRatio));
}

/**
 * Hauteur, au-dessus de la dalle, du centre de la barre de vie d'une plante
 * de cette hauteur ; sans elle, celle d'un cube à cette pousse.
 */
export function lifeBarAltitude(
  cellSize: number,
  growthRatio: number,
  plantHeight = plantSide(cellSize, growthRatio),
): number {
  return plantHeight + LIFE_BAR_GAP * cellSize;
}

/** Échelle d'une ligne de tant de pastilles : moins de 1 si elle déborde. */
export function behaviorBadgeScale(count: number): number {
  const width =
    count * BEHAVIOR_BADGE_SIZE + Math.max(0, count - 1) * BEHAVIOR_BADGE_GAP;
  return width > 0 ? Math.min(1, BEHAVIOR_BADGE_ROW_MAX_WIDTH / width) : 1;
}

/** Place du centre de chaque pastille d'une ligne, depuis son milieu. */
export function behaviorBadgePlaces(count: number): ReadonlyArray<number> {
  const step =
    (BEHAVIOR_BADGE_SIZE + BEHAVIOR_BADGE_GAP) * behaviorBadgeScale(count);
  return Array.from(
    { length: count },
    (_, rank) => (rank - (count - 1) / 2) * step,
  );
}

/**
 * Hauteur, au-dessus de la dalle, du centre d'un score de diagnostic : le
 * cœur d'une plante adulte, pour qu'il se lise sur elle et sous sa barre.
 */
export function scoreLabelAltitude(cellSize: number): number {
  return plantSide(cellSize, 1) / 2;
}

/**
 * Échelle d'un score de tant de caractères : 1 tant qu'il tient sur sa case,
 * moins quand il est trop long.
 */
export function scoreLabelScale(characterCount: number): number {
  const width = Math.max(1, characterCount) * SCORE_GLYPH_WIDTH;
  return Math.min(1, SCORE_LABEL_MAX_WIDTH / width);
}
