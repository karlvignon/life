import type { ErrorCode } from "@/shared/contracts/errors";
import { message, type Message } from "../../Core/I18n/Message";

/** Durée d'affichage d'un refus, en millisecondes de temps réel. */
export const PLAY_NOTICE_DURATION_MS = 2_500;

/** Une phrase par code de refus du serveur (`contracts/errors.ts`). */
const MESSAGES: Readonly<Record<ErrorCode, Message>> = Object.freeze({
  PLAYER_NOT_FOUND: message("cards:playRejection.playerNotFound"),
  NOT_ALLOWED: message("cards:playRejection.notAllowed"),
  CARD_NOT_IN_HAND: message("cards:playRejection.cardNotInHand"),
  CARD_UNKNOWN: message("cards:playRejection.cardUnknown"),
  NOT_ENOUGH_STAMINA: message("cards:playRejection.notEnoughStamina"),
  PLACEMENT_EMPTY: message("cards:playRejection.placementInvalid"),
  CELL_OUT_OF_BOUNDS: message("cards:playRejection.cellOutOfBounds"),
  CELL_DUPLICATED: message("cards:playRejection.placementInvalid"),
  CELL_OCCUPIED: message("cards:playRejection.cellOccupied"),
  OUT_OF_SEED_RANGE: message("cards:playRejection.outOfSeedRange"),
  PLACEMENT_INVALID: message("cards:playRejection.placementInvalid"),
  TARGET_NO_CELL: message("cards:playRejection.targetNoCell"),
  TARGET_WRONG_FAMILY: message("cards:playRejection.targetWrongFamily"),
  TARGET_HAS_POWER: message("cards:playRejection.targetHasPower"),
  CARD_NO_CELL: message("cards:playRejection.cardNoCell"),
  CARD_CELL_OUTSIDE_GRID: message("cards:playRejection.cardCellOutsideGrid"),
  CARD_CELL_DUPLICATED: message("cards:playRejection.cardCellDuplicated"),
  CARD_FAMILY_NOT_ALLOWED: message("cards:playRejection.cardFamilyNotAllowed"),
  CARD_ESSENCE_NOT_ALLOWED: message(
    "cards:playRejection.cardEssenceNotAllowed",
  ),
  CARD_POWER_NOT_ALLOWED: message("cards:playRejection.cardPowerNotAllowed"),
  CARD_OVER_BUDGET: message("cards:playRejection.cardOverBudget"),
  CARD_ID_TAKEN: message("cards:playRejection.cardIdTaken"),
  CARD_INVALID: message("cards:playRejection.cardInvalid"),
  CARD_NOT_BEHAVIOR: message("cards:playRejection.cardNotBehavior"),
  CARD_CAPACITY_INVALID: message("cards:playRejection.cardCapacityInvalid"),
  CARD_LOCKED: message("cards:playRejection.cardLocked"),
  MATCH_ENDED: message("cards:playRejection.matchEnded"),
});

/** Phrase montrée au joueur quand sa carte n'a pas été jouée. */
export function describePlayRejection(reason: ErrorCode): Message {
  return MESSAGES[reason];
}
