import type { AttributeId } from "../contracts/Attribute";
import type { EssenceId } from "../contracts/Essence";
import type { CardBehaviorDefinition } from "./Card.type";

/**
 * Barème unique du coût en stamina d'une carte. Aucune carte ne déclare son
 * coût : il est toujours calculé depuis son contenu avec ces valeurs.
 */
export const CARD_COST = Object.freeze({
  /** Chaque cellule posée sur le motif. */
  cell: 5,
  /** Chaque essence assignée à la carte, en plus des essences de famille. */
  assignedEssence: 20,
  /** Chaque pouvoir de carte (voir CARD_POWER_BEHAVIOR_KINDS). */
  power: 20,
  /** Coût au-delà duquel une carte est refusée. */
  maximum: 100,
});

/**
 * Comportements de carte comptés comme un pouvoir payant. Les autres (semis à
 * l'aveugle, suite de naissances) sont gratuits, de même qu'un comportement
 * `cell.modifiers` qui ne touche que des attributs gratuits.
 */
export const CARD_POWER_BEHAVIOR_KINDS: ReadonlyArray<
  CardBehaviorDefinition["kind"]
> = Object.freeze([
  "lifecycle.effects",
  "lifecycle.formation-heal",
  "cell.modifiers",
]);

/** Attributs qu'une carte modifie sans rien payer : la portée de semis. */
export const FREE_CARD_ATTRIBUTES: ReadonlyArray<AttributeId> = Object.freeze([
  "seedRange",
]);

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
 * les essences gratuites (l'essence type de chaque famille). Chacune est payée
 * une fois, quel que soit le nombre de cases qui la portent.
 */
export function assignedEssenceIds(
  cells: ReadonlyArray<{ readonly essenceId?: EssenceId }>,
  freeEssenceIds: Iterable<EssenceId> = [],
): ReadonlyArray<EssenceId> {
  const free = new Set(freeEssenceIds);
  const assigned = new Set<EssenceId>();
  for (const { essenceId } of cells) {
    if (essenceId !== undefined && !free.has(essenceId)) {
      assigned.add(essenceId);
    }
  }
  return [...assigned];
}

/**
 * Pouvoirs d'une carte : ceux qu'elle donne à toutes ses cases et ceux que
 * portent certaines cases seulement. Chacun est payé une fois, quel que soit
 * le nombre de cases qui le portent.
 */
export function countCardPowers(
  behaviors: ReadonlyArray<CardBehaviorDefinition> = [],
  cells: ReadonlyArray<{
    readonly behaviors?: ReadonlyArray<CardBehaviorDefinition>;
  }> = [],
): number {
  const powerIds = new Set<string>();
  for (const behavior of [
    ...behaviors,
    ...cells.flatMap((cell) => cell.behaviors ?? []),
  ]) {
    if (isCardPower(behavior)) powerIds.add(behavior.id);
  }
  return powerIds.size;
}

function isCardPower(behavior: CardBehaviorDefinition): boolean {
  if (!CARD_POWER_BEHAVIOR_KINDS.includes(behavior.kind)) return false;
  return (
    behavior.kind !== "cell.modifiers" ||
    behavior.modifiers.some(
      ({ attribute }) => !FREE_CARD_ATTRIBUTES.includes(attribute),
    )
  );
}
