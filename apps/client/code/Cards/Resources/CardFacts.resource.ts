import type { CardId } from "@/shared/content/cards/Card.type";
import type { PlayerId } from "@/shared/content/players";
import type { ErrorCode } from "@/shared/contracts/errors";
import type { CardSaveResult } from "@/shared/contracts/events";
import { defineFrameEvents } from "../../Core/Events/FrameEvents";

/**
 * Ce que l'autorité vient de décider des cartes, tel que le client l'a reçu.
 * Vit une frame.
 */
export type CardFactMap = {
  "card:played": { playerId: PlayerId; cardId: CardId };
  "card:play-rejected": {
    playerId: PlayerId;
    cardId: CardId;
    /** Le code de refus du serveur. */
    reason: ErrorCode;
  };
  "card:created": { playerId: PlayerId; cardId: CardId };
  "card:create-rejected": { playerId: PlayerId; reason: ErrorCode };
  /** Ce qu'a donné la garde d'une carte créée dans « Your cards ». */
  "card:saved": { playerId: PlayerId; cardId: CardId; result: CardSaveResult };
  /** Gagnée en ramassant un pickup : elle est déjà dans la main reçue. */
  "card:looted": { playerId: PlayerId; cardId: CardId };
  "card:discard-rejected": {
    playerId: PlayerId;
    cardId: CardId;
    reason: ErrorCode;
  };
};

export const CardFacts = defineFrameEvents<CardFactMap>("cards.facts");
