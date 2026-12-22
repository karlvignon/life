import { BLIND_SEEDING_BEHAVIOR } from "../../contracts/Behavior";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior, STARTING_SEED_RANGE_VALUE } from "../SeedRange";

export const FLORA_START_CARD = Object.freeze({
  id: "flora:start",
  familyId: "flora",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "START",
  rulesText: `Départ Flora. Pose sans portée préalable et crée une portée de semis de ${STARTING_SEED_RANGE_VALUE} cases.`,
  behaviors: Object.freeze([
    seedRangeBehavior(STARTING_SEED_RANGE_VALUE),
    BLIND_SEEDING_BEHAVIOR,
  ]),
}) satisfies CardDefinition;
