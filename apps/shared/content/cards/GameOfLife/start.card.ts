import { BLIND_SEEDING_BEHAVIOR } from "../../behaviors";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

export const GAME_OF_LIFE_START_CARD = Object.freeze({
  id: "game-of-life:start",
  familyId: "game-of-life",
  patterns: Object.freeze({ square: cardPattern("x=1;y=1;cells=1") }),
  label: "START",
  behaviors: Object.freeze([seedRangeBehavior(4), BLIND_SEEDING_BEHAVIOR]),
}) satisfies CardDefinition;
