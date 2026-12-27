import type { ErrorCode } from "@/shared/contracts/errors";

/** Durée d'affichage d'un refus, en millisecondes de temps réel. */
export const PLAY_NOTICE_DURATION_MS = 2_500;

/** Une phrase par code de refus du serveur (`contracts/errors.ts`). */
const MESSAGES: Readonly<Record<ErrorCode, string>> = Object.freeze({
  PLAYER_NOT_FOUND: "Joueur inconnu",
  NOT_ALLOWED: "Action non autorisée",
  CARD_NOT_IN_HAND: "Cette carte n'est plus en main",
  CARD_UNKNOWN: "Carte inconnue",
  NOT_ENOUGH_STAMINA: "Pas assez de stamina",
  PLACEMENT_EMPTY: "Pose impossible",
  CELL_OUT_OF_BOUNDS: "Hors de la carte",
  CELL_DUPLICATED: "Pose impossible",
  CELL_OCCUPIED: "Case déjà occupée",
  OUT_OF_SEED_RANGE: "Hors de portée de semis",
  ROTATION_INVALID: "Orientation impossible",
  PLACEMENT_INVALID: "Pose impossible",
  CARD_NO_CELL: "Carte sans cellule",
  CARD_CELL_OUTSIDE_GRID: "Cellule hors de la grille",
  CARD_CELL_DUPLICATED: "Deux cellules sur la même case",
  CARD_FAMILY_NOT_ALLOWED: "Famille non autorisée",
  CARD_ESSENCE_NOT_ALLOWED: "Essence non autorisée",
  CARD_POWER_NOT_ALLOWED: "Pouvoir non autorisé",
  CARD_OVER_BUDGET: "Carte trop chère",
  CARD_ID_TAKEN: "Carte déjà créée",
  CARD_INVALID: "Carte impossible",
  CARD_LOCKED: "Cette carte ne se retire pas",
  MATCH_ENDED: "La partie est terminée",
});

/** Phrase montrée au joueur quand sa carte n'a pas été jouée. */
export function describePlayRejection(reason: ErrorCode): string {
  return MESSAGES[reason];
}
