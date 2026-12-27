import { BLIND_SEEDING_BEHAVIOR } from "../../behaviors";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior, STARTING_SEED_RANGE_VALUE } from "../SeedRange";

/**
 * Point de départ d'un joueur : une cellule Fixture au centre d'une grille
 * 3×3, posable sans portée préalable. La carte quitte la main une fois jouée.
 *
 * Aucun joueur ne la reçoit : la partie pose elle-même le spawn de chacun
 * (`SPAWN_FIXTURE`). Elle reste au catalogue pour une partie qui la donne
 * exprès (`initialHand`).
 */
export const FIXTURE_SPAWN_CARD = Object.freeze({
  id: "fixture:spawn",
  familyId: "fixture",
  patterns: Object.freeze({ square: cardPattern("x=3;y=3;cells=000010000") }),
  label: "Spawn",
  rulesText: `Usage unique. Pose 1 Fixture sans portée préalable et crée une portée de semis de ${STARTING_SEED_RANGE_VALUE} cases.`,
  consumable: true,
  behaviors: Object.freeze([
    seedRangeBehavior(STARTING_SEED_RANGE_VALUE),
    BLIND_SEEDING_BEHAVIOR,
  ]),
}) satisfies CardDefinition;
