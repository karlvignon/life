import { BehaviorInheritanceScore, type CardDefinition } from "../Card.type";

export const HEAL_MUSHROOM_CARD = Object.freeze({
  familyId: "mushroom",
  patternId: "heal-mushroom",
  label: "HealMushroom",
  staminaCost: 30,
  rulesText:
    "Formation — tous les 10 cycles, soigne de 5 la cellule N encadrée par les 3 champignons.",
  patternAnnotations: Object.freeze([
    Object.freeze({ x: 1, y: 1, label: "N" }),
  ]),
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 3 },
    {
      type: "formation-heal" as const,
      id: "heal-mushroom-formation",
      inheritableScore: BehaviorInheritanceScore.NONE,
      every: 10,
      amount: 5,
      target: Object.freeze({ offsetX: 0, offsetY: -1 }),
      requiredNeighbors: Object.freeze([
        Object.freeze({ offsetX: -1, offsetY: -1 }),
        Object.freeze({ offsetX: 1, offsetY: -1 }),
      ]),
      requiredEssenceId: "mushroom",
    },
  ]),
}) satisfies CardDefinition;
