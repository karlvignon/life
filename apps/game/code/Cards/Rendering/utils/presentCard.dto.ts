import type { CellOffset } from "../../../Map/Types/Grid.type";
import type { Card } from "../../Model/Card";
import type { CardId, EssenceFamilyId } from "../../Types/CardUi.type";

export interface CardPatternViewData {
  readonly id: string;
  readonly bounds: Readonly<{ width: number; height: number }>;
  readonly cells: ReadonlyArray<Readonly<CellOffset>>;
  readonly cellCount: number;
  readonly annotations: ReadonlyArray<
    Readonly<{ x: number; y: number; label: string }>
  >;
}

export interface CardStatsViewData {
  readonly life: number;
  readonly maximumLife: number;
  readonly reproducibility: number;
}

/** Donnees deja assemblees pour le rendu, sans interpretation des behaviors. */
export interface CardViewData {
  readonly id: CardId;
  readonly familyId: EssenceFamilyId;
  readonly familyLabel: string;
  readonly label: string;
  readonly staminaCost: number;
  readonly rulesText: string;
  readonly flavorText: string;
  readonly essence: Readonly<{
    id: string;
    name: string;
    color: number;
  }>;
  readonly pattern: CardPatternViewData;
  readonly stats: CardStatsViewData;
}

/**
 * Transforme une carte metier en snapshot de presentation immuable.
 * Les textes de regle restent declaratifs : le presenter ne lit aucun behavior.
 */
export function transformToCardViewData(card: Card): CardViewData {
  const bounds = card.pattern.getBounds();
  const cells = card.pattern
    .getCells()
    .map((cell) => Object.freeze({ x: cell.x, y: cell.y }));
  const properties = card.essence.getInitialProperties();
  const annotations = card.patternAnnotations.map((annotation) =>
    Object.freeze({ ...annotation }),
  );

  return Object.freeze({
    id: card.id,
    familyId: card.familyId,
    familyLabel: formatFamilyLabel(card.familyId),
    label: card.label,
    staminaCost: card.staminaCost,
    rulesText: card.rulesText.trim(),
    flavorText: card.flavorText.trim(),
    essence: Object.freeze({
      id: card.essence.id,
      name: card.essence.name,
      color: card.essence.color,
    }),
    pattern: Object.freeze({
      id: card.pattern.id,
      bounds: Object.freeze({ ...bounds }),
      cells: Object.freeze(cells),
      cellCount: cells.length,
      annotations: Object.freeze(annotations),
    }),
    stats: Object.freeze({
      life: properties.life,
      maximumLife: properties.maximumLife,
      reproducibility: properties.reproducibility,
    }),
  });
}

export function formatFamilyLabel(familyId: EssenceFamilyId): string {
  return familyId
    .split("-")
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`)
    .join(" ");
}
