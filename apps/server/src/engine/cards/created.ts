import type { ErrorCode } from "@/shared/contracts/errors";
import type { CardDefinition } from "@/shared/content/cards/Card.type";
import type { CreatedCardIssue } from "@/shared/content/cards/CardCatalog";
import {
  createCustomCard,
  customCardIssues,
  type CustomCardDraft,
  type CustomCardIssue,
} from "@/shared/content/cards/CustomCard";
import { matchContent } from "../content";
import type { MatchState } from "../types";

const DRAFT_ISSUE_CODES: Record<CustomCardIssue, ErrorCode> = {
  "no-cell": "CARD_NO_CELL",
  "cell-outside-grid": "CARD_CELL_OUTSIDE_GRID",
  "duplicate-cell": "CARD_CELL_DUPLICATED",
  "family-not-allowed": "CARD_FAMILY_NOT_ALLOWED",
  "power-not-allowed": "CARD_POWER_NOT_ALLOWED",
  "over-budget": "CARD_OVER_BUDGET",
};

const CATALOG_ISSUE_CODES: Record<CreatedCardIssue, ErrorCode> = {
  "family-not-allowed": "CARD_FAMILY_NOT_ALLOWED",
  "id-taken": "CARD_ID_TAKEN",
  "essence-not-allowed": "CARD_ESSENCE_NOT_ALLOWED",
  "over-budget": "CARD_OVER_BUDGET",
  invalid: "CARD_INVALID",
};

/**
 * Pourquoi ce dessin ne peut pas devenir une carte de la partie, `null` s'il
 * le peut. Le dessin est revalidé et son coût recalculé depuis ses cellules,
 * d'où qu'il vienne : dessiné à l'instant ou gardé d'une autre partie.
 * Aucune modification de l'état.
 */
export function createdCardRefusal(
  state: MatchState,
  draft: CustomCardDraft,
): ErrorCode | null {
  const [draftIssue] = customCardIssues(draft);
  if (draftIssue) return DRAFT_ISSUE_CODES[draftIssue];

  let definition: CardDefinition;
  try {
    definition = createCustomCard(draft, state.rules.grid.kind);
  } catch {
    return "CARD_INVALID";
  }
  const check = matchContent(state).cards.checkCreatedCard(definition);
  return check.accepted ? null : CATALOG_ISSUE_CODES[check.issue];
}

/**
 * Fait entrer la carte au catalogue de la partie. Le brouillon suffit à la
 * refaire : c'est lui que l'état garde. À n'appeler qu'après
 * `createdCardRefusal`.
 */
export function registerCreatedCard(
  state: MatchState,
  draft: CustomCardDraft,
): void {
  state.cards.created.push(draft);
}
