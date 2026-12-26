import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { TURNING_MUSHROOM_SEQUENCE } from "../EssenceBehaviors";
import { seedRangeBehavior } from "../SeedRange";

export const TURNING_MUSHROOM_CARD = Object.freeze({
  id: "mushroom:turning-mushroom",
  familyId: "mushroom",
  pattern: cardPattern("x=1;y=1;cells=1", "turning-mushroom"),
  label: "TurningMushroom",
  rulesText:
    "Croissance — chaque naissance part de la précédente : ↓, ↓, →, →, puis recommence.",
  behaviors: Object.freeze([seedRangeBehavior(3), TURNING_MUSHROOM_SEQUENCE]),
}) satisfies CardDefinition;
