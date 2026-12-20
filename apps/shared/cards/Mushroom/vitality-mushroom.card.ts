import { BehaviorInheritanceScore, type CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const VITALITY_MUSHROOM_CARD = Object.freeze({
  id: "mushroom:vitality-mushroom",
  familyId: "mushroom",
  pattern: cardPattern("x=1;y=1;cells=1"),
  label: "VitalityMushroom",
  rulesText:
    "Cri de guerre — donne +5 reproductibilité aux 8 cellules voisines. Effet transmissible sans limite.",
  behaviors: Object.freeze([
    { type: "seed-range" as const, value: 3 },
    {
      type: "lifecycle-effects" as const,
      id: "vitality-mushroom-birth",
      inheritableScore: BehaviorInheritanceScore.INFINITE,
      onBirth: Object.freeze(
        [
          { offsetX: -1, offsetY: -1 },
          { offsetX: 0, offsetY: -1 },
          { offsetX: 1, offsetY: -1 },
          { offsetX: -1, offsetY: 0 },
          { offsetX: 1, offsetY: 0 },
          { offsetX: -1, offsetY: 1 },
          { offsetX: 0, offsetY: 1 },
          { offsetX: 1, offsetY: 1 },
        ].map((target) =>
          Object.freeze({
            type: "tile-data:add" as const,
            target: Object.freeze(target),
            property: "reproducibility" as const,
            value: 5,
          }),
        ),
      ),
    },
  ]),
}) satisfies CardDefinition;
