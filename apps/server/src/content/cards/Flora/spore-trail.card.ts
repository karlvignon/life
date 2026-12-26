import { SPORE_TRAIL_OFFSETS, SPORE_TRAIL_RANGE } from "../../spores";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { SPORE_GERMINATION_RULES_TEXT, sporeBehavior } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

/** Râle d'agonie de la carte : une traînée de spores devant la fleur. */
export const SPORE_TRAIL_BEHAVIOR = sporeBehavior(
  "spore-trail-death",
  SPORE_TRAIL_OFFSETS,
);

/**
 * Fleur qui, à sa mort, sème une ligne de spores devant elle : le sens est
 * celui où la carte a été tournée à la pose.
 */
export const SPORE_TRAIL_CARD = Object.freeze({
  id: "flora:spore-trail",
  familyId: "flora",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "SporeTrail",
  rulesText: `Râle d’agonie — dépose un spore sur chaque case libre devant elle, jusqu’à ${SPORE_TRAIL_RANGE} cases. ${SPORE_GERMINATION_RULES_TEXT}`,
  behaviors: Object.freeze([seedRangeBehavior(3), SPORE_TRAIL_BEHAVIOR]),
  inStartingHand: true,
}) satisfies CardDefinition;
