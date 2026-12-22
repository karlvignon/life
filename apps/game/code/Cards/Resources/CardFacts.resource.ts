import type { CardId } from "@/shared/cards/Card.type";
import type { PlayerId } from "@/shared/contracts/Player";
import { defineFrameEvents } from "../../Core/Events/FrameEvents";
import type { PlacementRejection } from "../../Map/main";

/**
 * Pourquoi une carte n'a pas été jouée : un refus de Cards, ou celui de la
 * carte (`PlacementRejection`). `invalid-placement` couvre une donnée de
 * cellule que Map refuse à la pose.
 */
export type CardPlayRejection =
  | PlacementRejection
  | "invalid-command"
  | "unknown-player"
  | "not-in-hand"
  | "unknown-card"
  | "insufficient-stamina"
  | "invalid-placement";

/** Ce que Cards vient de décider. Vit une frame ; seule Cards y émet. */
export type CardFactMap = {
  "card:played": { playerId: PlayerId; cardId: CardId };
  "card:play-rejected": {
    playerId: PlayerId;
    cardId: CardId;
    reason: CardPlayRejection;
  };
  "card:created": { playerId: PlayerId; cardId: CardId };
  "card:create-rejected": { playerId: PlayerId; reason: string };
};

export const CardFacts = defineFrameEvents<CardFactMap>("cards.facts");
