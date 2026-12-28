import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import {
  TURNING_MUSHROOM_SEQUENCE,
  TURNING_MUSHROOM_SEQUENCE_TEXT,
} from "../EssenceBehaviors";
import { MUSHROOM_SEED_RANGE_VALUE, seedRangeBehavior } from "../SeedRange";

export const TURNING_MUSHROOM_CARD = Object.freeze({
  id: "mushroom:turning-mushroom",
  familyId: "mushroom",
  patterns: Object.freeze({
    square: cardPattern("x=1;y=1;cells=1", "turning-mushroom"),
  }),
  label: "TurningMushroom",
  rulesText: Object.freeze({
    square: `Croissance — chaque naissance part de la précédente : ${TURNING_MUSHROOM_SEQUENCE_TEXT.square}, puis recommence.`,
    hex: `Croissance — chaque naissance part de la précédente : ${TURNING_MUSHROOM_SEQUENCE_TEXT.hex}, puis recommence.`,
  }),
  behaviors: Object.freeze([
    seedRangeBehavior(MUSHROOM_SEED_RANGE_VALUE),
    TURNING_MUSHROOM_SEQUENCE,
  ]),
}) satisfies CardDefinition;
