import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { DUPLICATION_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

export const DUPLICATION_FLORA_CARD = Object.freeze({
  id: "flora:duplication-flora",
  familyId: "flora",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "DuplicationFlora",
  rulesText: DUPLICATION_POWER.rulesText,
  behaviors: Object.freeze([seedRangeBehavior(3), DUPLICATION_POWER.behavior]),
}) satisfies CardDefinition;
