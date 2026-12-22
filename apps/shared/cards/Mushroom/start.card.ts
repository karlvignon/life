import { BLIND_SEEDING_BEHAVIOR } from "../../contracts/Behavior";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior, STARTING_SEED_RANGE_VALUE } from "../SeedRange";

export const MUSHROOM_START_CARD = Object.freeze({
  id: "mushroom:start",
  familyId: "mushroom",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "START",
  rulesText: `Départ Mushroom. Pose sans portée préalable et crée une portée de semis de ${STARTING_SEED_RANGE_VALUE} cases.`,
  behaviors: Object.freeze([
    seedRangeBehavior(STARTING_SEED_RANGE_VALUE),
    BLIND_SEEDING_BEHAVIOR,
  ]),
}) satisfies CardDefinition;
