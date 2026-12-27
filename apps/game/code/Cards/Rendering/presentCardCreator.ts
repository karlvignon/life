import type { GridKind } from "@/shared/content/map/grid";
import type { EssenceId } from "@/shared/content/cards/Card.type";
import { CARD_COST } from "@/shared/content/cards/CardCost";
import {
  cardPowersOfFamily,
  getCardPower,
  type CardPowerId,
} from "@/shared/content/cards/CardPower";
import {
  CUSTOM_CARD_GRID_SIZE,
  type CustomCardIssue,
} from "@/shared/content/cards/CustomCard";
import type { CardCatalog } from "../Resources/CardCatalog.resource";
import type { CardCreator } from "../Resources/CardCreator.resource";
import type {
  EssenceFamily,
  EssenceFamilyId,
} from "@/shared/content/cards/CardCatalog.type";

/** Couleur d'une cellule dont la famille n'est plus au catalogue. */
const UNKNOWN_CELL_COLOR = 0x64748b;

const PICK_FAMILY_HINT = "Pick a family to place cells";

const ISSUE_HINTS: Readonly<Record<CustomCardIssue, string>> = {
  "no-cell": "Place at least one cell",
  "cell-outside-grid": "A cell is outside the grid",
  "duplicate-cell": "A cell is placed twice",
  "family-not-allowed": "A cell uses a family that cannot be picked",
  "power-not-allowed": "A cell has a power its family cannot use",
  "over-budget": "Over the maximum cost",
};

const TITLES: Readonly<Record<CardCreatorMode, (label: string) => string>> = {
  create: () => "Create a card",
  copy: (label) => `Copy of ${label}`,
  replace: (label) => `Edit ${label}`,
};

const NOTES: Readonly<Record<CardCreatorMode, string>> = {
  create: "",
  copy: "Locked card: it stays, Create adds a copy",
  replace: "Replaces this card in your hand",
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

export interface CardCreatorPowerOption {
  readonly id: CardPowerId;
  readonly label: string;
  readonly glyph: string;
  /** Effet du pouvoir, tel que l'affiche la carte. */
  readonly rulesText: string;
  readonly active: boolean;
}

export interface CardCreatorCellView {
  readonly x: number;
  readonly y: number;
  /** Couleur de l'essence de la cellule : elle montre aussi sa famille. */
  readonly color: number;
  /** Vrai pour une essence assignée, à distinguer de celle de la famille. */
  readonly assigned: boolean;
  /** Repères des pouvoirs de la cellule, une lettre chacun. */
  readonly powerGlyphs: string;
}

/**
 * Où en est le budget face à la prochaine cellule :
 * - `over` : la carte, ou cette cellule à elle seule, dépasse le maximum ;
 * - `tight` : les deux prix additionnés le dépassent ;
 * - `within` : il reste la place de la payer.
 */
export type BrushBudget = "within" | "tight" | "over";

/**
 * Ce que la validation fera : une carte nouvelle, la copie d'une carte
 * verrouillée, ou le remplacement d'une carte créée pendant la partie.
 */
export type CardCreatorMode = "create" | "copy" | "replace";

/** État du créateur de carte déjà assemblé pour la modale. */
export interface CardCreatorViewData {
  readonly mode: CardCreatorMode;
  readonly title: string;
  /** Rappel sous le titre ; vide pour une carte nouvelle. */
  readonly note: string;
  readonly validateLabel: string;
  /** Vrai si la carte sera aussi gardée dans « Your cards ». */
  readonly saved: boolean;
  readonly families: ReadonlyArray<CardCreatorFamilyOption>;
  /** Essences de la famille choisie ; vide tant qu'aucune ne l'est. */
  readonly essences: ReadonlyArray<CardCreatorEssenceOption>;
  /** Pouvoirs de la famille choisie ; vide si elle n'en a pas. */
  readonly powers: ReadonlyArray<CardCreatorPowerOption>;
  /** Ce que la carte paie, une fois, dès qu'une case porte un pouvoir donné. */
  readonly powerCost: number;
  /**
   * Plus grand nombre d'essences qu'une famille propose : la modale leur
   * réserve cette place pour ne pas bouger d'une famille à l'autre.
   */
  readonly essenceSlots: number;
  readonly familySelected: boolean;
  readonly gridSize: number;
  /**
   * Forme des cases de la grille de création : celle de la carte de la
   * partie. Un dessin vaut pour ce type de grille.
   */
  readonly gridKind: GridKind;
  readonly cells: ReadonlyArray<CardCreatorCellView>;
  readonly cost: number;
  /** Prix de la cellule que le prochain clic pose, prise seule. */
  readonly brushCost: number;
  readonly brushBudget: BrushBudget;
  readonly maximumCost: number;
  /** Ce qui manque encore pour valider ; vide quand la carte est prête. */
  readonly hint: string;
  readonly canCreate: boolean;
}

export function presentCardCreator(
  creator: CardCreator,
  catalog: CardCatalog,
): CardCreatorViewData {
  const families = catalog.creatableFamilies;
  const family =
    creator.selectedFamilyId === null
      ? undefined
      : families.find(({ id }) => id === creator.selectedFamilyId);
  const selectedPowerIds = creator.selectedPowerIds;
  const issues = creator.issues;
  const edited = creator.editedCard;
  const mode: CardCreatorMode = !edited
    ? "create"
    : edited.replaceable
      ? "replace"
      : "copy";

  return {
    mode,
    title: TITLES[mode](edited?.label ?? ""),
    note: NOTES[mode],
    validateLabel: mode === "replace" ? "Replace" : "Create",
    saved: creator.isSaved,
    families: families.map(({ id, label, essence }) => ({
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
    powers: family
      ? cardPowersOfFamily(family.id, catalog.gridKind).map(
          ({ id, label, glyph, rulesText }) => ({
            id,
            label,
            glyph,
            rulesText,
            active: selectedPowerIds.includes(id),
          }),
        )
      : [],
    powerCost: CARD_COST.power,
    essenceSlots: Math.max(
      ...families.map(
        ({ assignableEssences }) => 1 + assignableEssences.length,
      ),
    ),
    familySelected: family !== undefined,
    gridSize: CUSTOM_CARD_GRID_SIZE,
    gridKind: catalog.gridKind,
    cells: creator.cells.map(({ x, y, familyId, essenceId, powerIds }) => {
      const cellFamily = catalog.getFamily(familyId);
      const assigned = assignedEssenceOf(cellFamily, essenceId);
      return {
        x,
        y,
        color:
          assigned?.color ?? cellFamily?.essence.color ?? UNKNOWN_CELL_COLOR,
        assigned: assigned !== undefined,
        powerGlyphs: (powerIds ?? [])
          .map((powerId) => getCardPower(powerId)?.glyph ?? "?")
          .join(""),
      };
    }),
    cost: creator.cost,
    brushCost: creator.brushCost,
    brushBudget: brushBudgetOf(creator),
    maximumCost: CARD_COST.maximum,
    hint:
      family === undefined && creator.cells.length === 0
        ? PICK_FAMILY_HINT
        : issues.length > 0
          ? ISSUE_HINTS[issues[0]!]
          : "",
    canCreate: issues.length === 0,
  };
}

function brushBudgetOf({ cost, brushCost }: CardCreator): BrushBudget {
  if (Math.max(cost, brushCost) > CARD_COST.maximum) return "over";
  return cost + brushCost > CARD_COST.maximum ? "tight" : "within";
}

function assignedEssenceOf(
  family: EssenceFamily | undefined,
  essenceId: EssenceId | undefined,
) {
  return family?.assignableEssences.find(({ id }) => id === essenceId);
}
