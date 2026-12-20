import type { EssenceId } from "@/shared/cards/Card.type";
import { CARD_COST } from "@/shared/cards/CardCost";
import {
  CUSTOM_CARD_GRID_SIZE,
  type CustomCardIssue,
} from "@/shared/cards/CustomCard";
import type { CardCatalog } from "../../Resources/CardCatalog.resource";
import type { CardCreator } from "../../Resources/CardCreator.resource";
import type { EssenceFamilyId } from "../../Types/CardUi.type";

/** Couleur d'une cellule posée avant qu'une famille ne soit choisie. */
const UNASSIGNED_CELL_COLOR = 0x64748b;

const ISSUE_HINTS: Readonly<Record<CustomCardIssue, string>> = {
  "missing-family": "Pick a family",
  "no-cell": "Place at least one cell",
  "cell-outside-grid": "A cell is outside the grid",
  "duplicate-cell": "A cell is placed twice",
  "over-budget": "Over the maximum cost",
};

export interface CardCreatorFamilyOption {
  readonly id: EssenceFamilyId;
  readonly label: string;
  readonly color: number;
  readonly active: boolean;
}

export interface CardCreatorEssenceOption {
  /** `null` désigne l'essence de la famille. */
  readonly id: EssenceId | null;
  readonly label: string;
  readonly color: number;
  readonly active: boolean;
  /** Ce que la carte paie, une fois, dès qu'une case porte cette essence. */
  readonly cost: number;
}

export interface CardCreatorCellView {
  readonly x: number;
  readonly y: number;
  readonly color: number;
  /** Vrai pour une essence assignée, à distinguer de celle de la famille. */
  readonly assigned: boolean;
}

/** État du créateur de carte déjà assemblé pour la modale. */
export interface CardCreatorViewData {
  readonly families: ReadonlyArray<CardCreatorFamilyOption>;
  /** Essences de la famille choisie ; vide tant qu'aucune ne l'est. */
  readonly essences: ReadonlyArray<CardCreatorEssenceOption>;
  readonly gridSize: number;
  readonly cells: ReadonlyArray<CardCreatorCellView>;
  readonly cost: number;
  readonly maximumCost: number;
  /** Ce qui manque encore pour valider ; vide quand la carte est prête. */
  readonly hint: string;
  readonly canCreate: boolean;
}

export function presentCardCreator(
  creator: CardCreator,
  catalog: CardCatalog,
): CardCreatorViewData {
  const family =
    creator.selectedFamilyId === null
      ? undefined
      : catalog.getFamily(creator.selectedFamilyId);
  const issues = creator.issues;

  return {
    families: catalog.families.map(({ id, label, essence }) => ({
      id,
      label,
      color: essence.color,
      active: id === family?.id,
    })),
    essences: family
      ? [
          {
            id: null,
            label: family.essence.name,
            color: family.essence.color,
            active: creator.selectedEssenceId === null,
            cost: 0,
          },
          ...family.assignableEssences.map(({ id, name, color }) => ({
            id,
            label: name,
            color,
            active: creator.selectedEssenceId === id,
            cost: CARD_COST.assignedEssence,
          })),
        ]
      : [],
    gridSize: CUSTOM_CARD_GRID_SIZE,
    cells: creator.cells.map(({ x, y, essenceId }) => ({
      x,
      y,
      color:
        family?.assignableEssences.find(({ id }) => id === essenceId)?.color ??
        family?.essence.color ??
        UNASSIGNED_CELL_COLOR,
      assigned: essenceId !== undefined,
    })),
    cost: creator.cost,
    maximumCost: CARD_COST.maximum,
    hint: issues.length > 0 ? ISSUE_HINTS[issues[0]!] : "",
    canCreate: issues.length === 0,
  };
}
