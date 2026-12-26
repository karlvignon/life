import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { HEAL_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

export const HEAL_MUSHROOM_CARD = Object.freeze({
  id: "mushroom:heal-mushroom",
  familyId: "mushroom",
  pattern: cardPattern("x=3;y=3;cells=000101010"),
  label: "HealMushroom",
  rulesText: HEAL_POWER.rulesText,
  patternAnnotations: Object.freeze([
    Object.freeze({ x: 1, y: 1, label: "N" }),
  ]),
  behaviors: Object.freeze([seedRangeBehavior(3), HEAL_POWER.behavior]),
}) satisfies CardDefinition;
