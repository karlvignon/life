import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { cardPowerRulesTexts, SPORE_TRAIL_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

/** Râle d'agonie de la carte : une traînée de spores devant la fleur. */
export const SPORE_TRAIL_BEHAVIOR = SPORE_TRAIL_POWER.behavior;

/**
 * Fleur qui, à sa mort, sème une ligne de spores devant elle : le sens est
 * celui où la carte a été tournée à la pose.
 */
export const SPORE_TRAIL_CARD = Object.freeze({
  id: "flora:spore-trail",
  familyId: "flora",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "SporeTrail",
  rulesText: cardPowerRulesTexts(SPORE_TRAIL_POWER.id),
  behaviors: Object.freeze([seedRangeBehavior(3), SPORE_TRAIL_BEHAVIOR]),
}) satisfies CardDefinition;
