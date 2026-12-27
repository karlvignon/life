import type { CellOffset, GridKind } from "@/shared/content/map/grid";
import type { Card } from "@/shared/content/cards/Card";
import type {
  CardId,
  EssenceFamilyId,
} from "@/shared/content/cards/CardCatalog.type";

export interface CardPatternViewData {
  /** Forme des cases du motif : celle de la carte où la carte se joue. */
  readonly gridKind: GridKind;
  readonly bounds: Readonly<{ width: number; height: number }>;
  /** Chaque case porte la couleur de sa propre essence. */
  readonly cells: ReadonlyArray<Readonly<CellOffset & { color: number }>>;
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
  /** Essence principale de la carte : couleur du cadre et statistiques. */
  readonly essence: Readonly<{
    id: string;
    name: string;
    color: number;
  }>;
  /** Noms des essences assignées en plus de celle de la famille. */
  readonly assignedEssenceNames: ReadonlyArray<string>;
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
    .map(({ x, y, essence }) => Object.freeze({ x, y, color: essence.color }));
  const essence = card.essence;
  const properties = essence.initialState;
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
      id: essence.id,
      name: essence.name,
      color: essence.color,
    }),
    assignedEssenceNames: Object.freeze(
      card.assignedEssences.map(({ name }) => name),
    ),
    pattern: Object.freeze({
      gridKind: card.gridKind,
      bounds: Object.freeze({ ...bounds }),
      cells: Object.freeze(cells),
      cellCount: cells.length,
      annotations: Object.freeze(annotations),
    }),
    stats: Object.freeze({
      life: properties.life,
      maximumLife: properties.maximumLife,
      reproducibility: properties.reproductionPoints,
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
