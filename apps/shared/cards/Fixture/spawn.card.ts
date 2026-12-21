import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

/**
 * Point de départ d'un joueur : une cellule Fixture au centre d'une grille
 * 3×3, posable sans portée préalable. La carte quitte la main une fois jouée.
 */
export const FIXTURE_SPAWN_CARD = Object.freeze({
  id: "fixture:spawn",
  familyId: "fixture",
  pattern: cardPattern("x=3;y=3;cells=000010000"),
  label: "Spawn",
  rulesText:
    "Usage unique. Pose 1 Fixture sans portée préalable et crée une portée de semis de 4 cases.",
  consumable: true,
  inStartingHand: true,
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 4 },
    { type: "blind-seeding" as const },
  ]),
}) satisfies CardDefinition;
