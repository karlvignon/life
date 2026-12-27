import type { GridKind } from "@/shared/content/map/grid";
import type { EssenceId } from "@/shared/content/cards/Card.type";
import { CARD_COST } from "@/shared/content/cards/CardCost";
import {
  cardPowersOfFamily,
  getCardPower,
} from "@/shared/content/cards/CardPower";
import {
  CUSTOM_CARD_GRID_SIZE,
  type CustomCardIssue,
} from "@/shared/content/cards/CustomCard";
import { familyLabelMessage } from "../../Core/I18n/content";
import { contentMessage, message, type Message } from "../../Core/I18n/Message";
import type { CardCatalog } from "../Resources/CardCatalog.resource";
import type { CardCreator } from "../Resources/CardCreator.resource";
import type {
  EssenceFamily,
  EssenceFamilyId,
} from "@/shared/content/cards/CardCatalog.type";
import { describeCardLabel, describeEssenceName } from "./presentCard";
import {
  describePowerLabel,
  presentPowerMarks,
  type PowerMarkView,
} from "./presentPowerMarks";

/** Couleur d'une cellule dont la famille n'est plus au catalogue. */
const UNKNOWN_CELL_COLOR = 0x64748b;

const ISSUE_HINTS: Readonly<Record<CustomCardIssue, Message>> = {
  "no-cell": message("cards:creator.hint.noCell"),
  "cell-outside-grid": message("cards:creator.hint.cellOutsideGrid"),
  "duplicate-cell": message("cards:creator.hint.duplicateCell"),
  "family-not-allowed": message("cards:creator.hint.familyNotAllowed"),
  "power-not-allowed": message("cards:creator.hint.powerNotAllowed"),
  "over-budget": message("cards:creator.hint.overBudget"),
};

const NOTES: Readonly<Record<CardCreatorMode, Message | null>> = {
  create: null,
  copy: message("cards:creator.note.copy"),
  replace: message("cards:creator.note.replace"),
};

export interface CardCreatorFamilyOption {
  readonly id: EssenceFamilyId;
  readonly label: Message;
  readonly color: number;
  readonly active: boolean;
}

export interface CardCreatorEssenceOption {
  /** `null` désigne l'essence de la famille. */
  readonly id: EssenceId | null;
  readonly label: Message;
  readonly color: number;
  readonly active: boolean;
  /** Ce que la carte paie, une fois, dès qu'une case porte cette essence. */
  readonly cost: number;
}

export interface CardCreatorPowerOption extends PowerMarkView {
  /** Repère d'une lettre, le même que sur les cases : il ne se traduit pas. */
  readonly glyph: string;
  /** Effet du pouvoir, tel que l'affiche la carte. */
  readonly rulesText: Message;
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
  /** Les mêmes pouvoirs, avec leur icône et leur couleur. */
  readonly powers: ReadonlyArray<PowerMarkView>;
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
  readonly title: Message;
  /** Rappel à côté du titre ; `null` pour une carte nouvelle. */
  readonly note: Message | null;
  readonly validateLabel: Message;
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
  /** Ce qui manque encore pour valider ; `null` quand la carte est prête. */
  readonly hint: Message | null;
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
    // Le titre nomme la carte dont le dessin est parti.
    title: message(
      `cards:creator.title.${mode}`,
      edited
        ? { label: describeCardLabel(edited.cardId, edited.label) }
        : undefined,
    ),
    note: NOTES[mode],
    validateLabel: message(
      mode === "replace"
        ? "cards:creator.validate.replace"
        : "cards:creator.validate.create",
    ),
    saved: creator.isSaved,
    families: families.map(({ id, label, essence }) => ({
      id,
      label: familyLabelMessage(id, label),
      color: essence.color,
      active: id === family?.id,
    })),
    essences: family
      ? [
          {
            id: null,
            label: describeEssenceName(family.essence),
            color: family.essence.color,
            active: creator.selectedEssenceId === null,
            cost: 0,
          },
          ...family.assignableEssences.map((essence) => ({
            id: essence.id,
            label: describeEssenceName(essence),
            color: essence.color,
            active: creator.selectedEssenceId === essence.id,
            cost: CARD_COST.assignedEssence,
          })),
        ]
      : [],
    powers: family
      ? cardPowersOfFamily(family.id, catalog.gridKind).map(
          ({ id, label, glyph, rulesText, behavior }) => ({
            id,
            label: describePowerLabel({ id, label }),
            glyph,
            display: behavior.display,
            rulesText: contentMessage(`powers.${id}.rulesText`, rulesText),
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
        powers: presentPowerMarks(powerIds ?? []),
      };
    }),
    cost: creator.cost,
    brushCost: creator.brushCost,
    brushBudget: brushBudgetOf(creator),
    maximumCost: CARD_COST.maximum,
    hint:
      family === undefined && creator.cells.length === 0
        ? message("cards:creator.hint.pickFamily")
        : issues.length > 0
          ? ISSUE_HINTS[issues[0]!]
          : null,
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
