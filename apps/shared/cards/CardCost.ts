import type { EssenceId } from "../contracts/Essence";
import type { CardBehaviorDefinition } from "./Card.type";

/**
 * Barème unique du coût en stamina d'une carte. Aucune carte ne déclare son
 * coût : il est toujours calculé depuis son contenu avec ces valeurs.
 */
export const CARD_COST = Object.freeze({
  /** Chaque cellule posée sur le motif. */
  cell: 5,
  /** Chaque essence assignée à la carte, en plus de celle de sa famille. */
  assignedEssence: 20,
  /** Chaque pouvoir de carte (voir CARD_POWER_BEHAVIOR_TYPES). */
  power: 20,
  /** Coût au-delà duquel une carte est refusée. */
  maximum: 100,
});

/**
 * Comportements de carte comptés comme un pouvoir payant. Les autres (portée
 * de semis, semis à l'aveugle, séquence de naissance) sont gratuits.
 */
export const CARD_POWER_BEHAVIOR_TYPES: ReadonlyArray<
  CardBehaviorDefinition["type"]
> = Object.freeze(["lifecycle-effects", "formation-heal"]);

export interface CardCostInput {
  readonly cellCount: number;
  readonly assignedEssenceCount?: number;
  readonly powerCount?: number;
}

/** Une carte vide coûte 0 : la création part de là. */
export function computeCardCost({
  cellCount,
  assignedEssenceCount = 0,
  powerCount = 0,
}: CardCostInput): number {
  return (
    cellCount * CARD_COST.cell +
    assignedEssenceCount * CARD_COST.assignedEssence +
    powerCount * CARD_COST.power
  );
}

/**
 * Essences assignées d'un motif : celles de ses cases, sans doublon et sans
 * celle de la famille. Chacune est payée une fois, quel que soit le nombre de
 * cases qui la portent.
 */
export function assignedEssenceIds(
  cells: ReadonlyArray<{ readonly essenceId?: EssenceId }>,
  familyEssenceId?: EssenceId,
): ReadonlyArray<EssenceId> {
  const assigned = new Set<EssenceId>();
  for (const { essenceId } of cells) {
    if (essenceId !== undefined && essenceId !== familyEssenceId) {
      assigned.add(essenceId);
    }
  }
  return [...assigned];
}

export function countCardPowers(
  behaviors: ReadonlyArray<CardBehaviorDefinition> = [],
): number {
  return behaviors.filter(({ type }) =>
    CARD_POWER_BEHAVIOR_TYPES.includes(type),
  ).length;
}
