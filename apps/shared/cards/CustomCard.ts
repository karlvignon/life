import type {
  CardCellDefinition,
  CardDefinition,
  CardId,
  EssenceFamilyId,
} from "./Card.type";
import {
  DEFAULT_CARD_SEED_RANGE_VALUE,
  ESSENCE_DEFINITIONS,
} from "./Card.catalog";
import { assignedEssenceIds, CARD_COST, computeCardCost } from "./CardCost";

/** Côté de la grille sur laquelle un joueur dessine sa carte. */
export const CUSTOM_CARD_GRID_SIZE = 4;

/**
 * Carte en cours de création par un joueur : une grille vide au départ, une
 * famille à choisir, puis des cases dont certaines portent une essence
 * assignée de cette famille.
 */
export interface CustomCardDraft {
  readonly id: CardId;
  readonly label: string;
  readonly familyId: EssenceFamilyId | null;
  /** Cases posées, en coordonnées de la grille de création. */
  readonly cells: ReadonlyArray<CardCellDefinition>;
}

export type CustomCardIssue =
  | "missing-family"
  | "no-cell"
  | "cell-outside-grid"
  | "duplicate-cell"
  | "over-budget";

/** Coût courant du brouillon : 0 tant qu'aucune case n'est posée. */
export function customCardCost(draft: CustomCardDraft): number {
  return computeCardCost({
    cellCount: draft.cells.length,
    assignedEssenceCount: assignedEssenceIds(
      draft.cells,
      familyEssenceIdOf(draft.familyId),
    ).length,
  });
}

/** Raisons pour lesquelles le brouillon ne peut pas encore devenir une carte. */
export function customCardIssues(
  draft: CustomCardDraft,
): ReadonlyArray<CustomCardIssue> {
  const issues = new Set<CustomCardIssue>();
  if (draft.familyId === null) issues.add("missing-family");
  if (draft.cells.length === 0) issues.add("no-cell");

  const visited = new Set<string>();
  for (const { x, y } of draft.cells) {
    if (!isInsideGrid(x) || !isInsideGrid(y)) issues.add("cell-outside-grid");
    const key = `${x}:${y}`;
    if (visited.has(key)) issues.add("duplicate-cell");
    visited.add(key);
  }

  if (customCardCost(draft) > CARD_COST.maximum) issues.add("over-budget");
  return [...issues];
}

/**
 * Transforme un brouillon valide en définition de carte. Le motif est recadré
 * sur ses cases : la carte se pose depuis sa première case, pas depuis le coin
 * de la grille de création.
 */
export function createCustomCard(draft: CustomCardDraft): CardDefinition {
  const issues = customCardIssues(draft);
  if (issues.length > 0 || draft.familyId === null) {
    throw new RangeError(
      `Custom card ${draft.id} is not valid: ${issues.join(", ")}`,
    );
  }

  const minX = Math.min(...draft.cells.map(({ x }) => x));
  const minY = Math.min(...draft.cells.map(({ y }) => y));
  const cells = [...draft.cells]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map(({ x, y, essenceId }) =>
      Object.freeze(
        essenceId === undefined
          ? { x: x - minX, y: y - minY }
          : { x: x - minX, y: y - minY, essenceId },
      ),
    );

  return Object.freeze({
    id: draft.id,
    familyId: draft.familyId,
    label: draft.label,
    pattern: Object.freeze({
      width: Math.max(...cells.map(({ x }) => x)) + 1,
      height: Math.max(...cells.map(({ y }) => y)) + 1,
      cells: Object.freeze(cells),
    }),
    behaviors: Object.freeze([
      Object.freeze({
        type: "seed-range" as const,
        value: DEFAULT_CARD_SEED_RANGE_VALUE,
      }),
    ]),
  });
}

function familyEssenceIdOf(familyId: EssenceFamilyId | null) {
  return ESSENCE_DEFINITIONS.find(({ id }) => id === familyId)
    ?.defaultEssenceId;
}

function isInsideGrid(coordinate: number): boolean {
  return (
    Number.isSafeInteger(coordinate) &&
    coordinate >= 0 &&
    coordinate < CUSTOM_CARD_GRID_SIZE
  );
}
