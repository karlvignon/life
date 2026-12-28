import {
  MUSHROOM_BLOOM_ESSENCE_ID,
  MUSHROOM_BLOOM_MINIMUM_PARENTS,
} from "../../essences";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { MUSHROOM_SEED_RANGE_VALUE, seedRangeBehavior } from "../SeedRange";

/**
 * Un champignon qui envahit : seul, il ne fait rien ; assez nombreux autour
 * d'une case libre, ils fleurissent, et la colonie déborde.
 *
 * Une cellule : le motif vaut sur toutes les grilles.
 */
export const MUSHROOM_BLOOM_CARD = Object.freeze({
  id: "mushroom:mushroom-bloom",
  familyId: "mushroom",
  patterns: Object.freeze({
    square: cardPattern("x=1;y=1;cells=1", MUSHROOM_BLOOM_ESSENCE_ID),
  }),
  label: "Bloom",
  rulesText: `Dès ${MUSHROOM_BLOOM_MINIMUM_PARENTS} Blooms autour d’une case : un Bloom y naît, et un autre à côté de chacun.`,
  behaviors: Object.freeze([seedRangeBehavior(MUSHROOM_SEED_RANGE_VALUE)]),
  inStartingHand: true,
}) satisfies CardDefinition;
