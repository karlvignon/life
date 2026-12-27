import type { WaypointRunnerDefinition } from "../behaviors";
import {
  MUSHROOM_SPROUT_2_BUFFER_CYCLES,
  MUSHROOM_SPROUT_2_ESSENCE_ID,
  type EssenceId,
} from "../essences";
import { oppositeOffset, type GridKind, type GridShape } from "../map/grid";
import { byGridKind, DEFAULT_GRID_KIND } from "../map/mapGrid";
import {
  BehaviorInheritanceScore,
  type CardBehaviorDefinition,
} from "./Card.type";

/**
 * Suite de naissances d'un Turning mushroom : deux fois derrière lui, deux
 * fois sur son côté (un cran de rotation depuis « devant »), puis recommence.
 * Sur une grille carrée : ↓, ↓, →, →.
 */
function turningMushroomSequence(shape: GridShape): CardBehaviorDefinition {
  const behind = Object.freeze(oppositeOffset(shape.forward));
  const side = Object.freeze(
    shape.rotateOffset(shape.forward, shape.rotations[1] ?? 0),
  );
  return Object.freeze({
    kind: "cell.relative-sequence" as const,
    id: "turning-mushroom-sequence",
    inheritableScore: BehaviorInheritanceScore.INFINITE,
    offsets: Object.freeze([behind, behind, side, side]),
  });
}

/** Comment le texte de règle montre cette suite, sur chaque type de grille. */
export const TURNING_MUSHROOM_SEQUENCE_TEXT: Readonly<
  Record<GridKind, string>
> = Object.freeze({ square: "↓, ↓, →, →", hex: "↙, ↙, →, →" });

/**
 * Course d'un Sprout 2 : sa tête fait naître la case suivante vers le
 * waypoint de son joueur, à son rythme. La même sur toutes les grilles : la
 * course se trace par la grille de la partie.
 */
export const SPROUT_2_RUNNER: WaypointRunnerDefinition = Object.freeze({
  kind: "cell.waypoint-runner" as const,
  id: "mushroom-sprout-2-runner",
  inheritableScore: BehaviorInheritanceScore.INFINITE,
  bufferCycles: MUSHROOM_SPROUT_2_BUFFER_CYCLES,
});

/**
 * Comportements qu'une cellule reçoit avec son essence, quand la carte qui la
 * pose est dessinée par un joueur : sans eux, l'essence ne ferait rien. Ils
 * viennent avec l'essence, et ne se paient pas en plus d'elle.
 */
const essenceCellBehaviorsOf = byGridKind(
  (shape): Readonly<Record<EssenceId, ReadonlyArray<CardBehaviorDefinition>>> =>
    Object.freeze({
      "turning-mushroom": Object.freeze([turningMushroomSequence(shape)]),
      [MUSHROOM_SPROUT_2_ESSENCE_ID]: Object.freeze([SPROUT_2_RUNNER]),
    }),
);

/** La suite d'un Turning mushroom sur une grille carrée, celle par défaut. */
export const TURNING_MUSHROOM_SEQUENCE: CardBehaviorDefinition =
  essenceCellBehaviorsOf(DEFAULT_GRID_KIND)["turning-mushroom"]![0]!;

export function essenceCellBehaviors(
  essenceId: EssenceId | undefined,
  gridKind: GridKind = DEFAULT_GRID_KIND,
): ReadonlyArray<CardBehaviorDefinition> {
  return (essenceId && essenceCellBehaviorsOf(gridKind)[essenceId]) || [];
}

/** Tout ce que les essences donnent à leurs cellules sur ce type de grille. */
export function allEssenceCellBehaviors(
  gridKind: GridKind,
): ReadonlyArray<CardBehaviorDefinition> {
  return Object.values(essenceCellBehaviorsOf(gridKind)).flat();
}
