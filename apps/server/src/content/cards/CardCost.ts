import type { AttributeId } from "../attributes";
import type { EssenceId } from "../essences";
import type { CardBehaviorDefinition } from "./Card.type";
import { CARD_COST } from "./CardCostTable";

export { CARD_COST };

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

/** Prix d'une cellule de cette famille. */
export function cellCost(familyId: string): number {
  return CARD_COST.cells[familyId] ?? CARD_COST.otherCell;
}

export interface CardCostInput {
  /** Famille de chaque cellule du motif : chacune se paie, même répétée. */
  readonly cellFamilyIds: ReadonlyArray<string>;
  readonly assignedEssenceCount?: number;
  readonly powerCount?: number;
}

/** Une carte vide coûte 0 : la création part de là. */
export function computeCardCost({
  cellFamilyIds,
  assignedEssenceCount = 0,
  powerCount = 0,
}: CardCostInput): number {
  return (
    cellFamilyIds.reduce((sum, familyId) => sum + cellCost(familyId), 0) +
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
