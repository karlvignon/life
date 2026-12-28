import {
  MUSHROOM_SPROUT_2_BUFFER_CYCLES,
  MUSHROOM_SPROUT_2_ESSENCE_ID,
  MUSHROOM_SPROUT_2_REPRODUCTION_POINTS,
} from "../../essences";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { SPROUT_2_RUNNER } from "../EssenceBehaviors";
import { MUSHROOM_SEED_RANGE_VALUE, seedRangeBehavior } from "../SeedRange";

/**
 * Une seule pousse, qui court vers le waypoint de son joueur : elle fait
 * naître la case suivante, qui prend le relais, et ainsi de suite. Arrivée
 * au waypoint, la course continue tout droit ; elle ne s'arrête que quand sa
 * reproductibilité est épuisée, ou au bord de la carte.
 *
 * Une cellule : le motif vaut sur toutes les grilles.
 */
export const MUSHROOM_SPROUT_2_CARD = Object.freeze({
  id: "mushroom:mushroom-sprout-2",
  familyId: "mushroom",
  patterns: Object.freeze({
    square: cardPattern("x=1;y=1;cells=1", MUSHROOM_SPROUT_2_ESSENCE_ID),
  }),
  label: "Sprout 2",
  rulesText: `Pose 1 pousse. Tous les ${MUSHROOM_SPROUT_2_BUFFER_CYCLES} cycles, elle avance d’une case vers ton waypoint (clic droit), puis tout droit. ${MUSHROOM_SPROUT_2_REPRODUCTION_POINTS} de reproductibilité.`,
  behaviors: Object.freeze([
    seedRangeBehavior(MUSHROOM_SEED_RANGE_VALUE),
    SPROUT_2_RUNNER,
  ]),
}) satisfies CardDefinition;
