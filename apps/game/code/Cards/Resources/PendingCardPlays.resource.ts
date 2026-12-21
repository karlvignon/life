import { defineResource } from "../../Core/ECS/ComponentType";
import type { CardHand } from "../Model/CardHand";
import type { CardId } from "../Types/CardUi.type";

/** Pose d'une carte à usage unique, en attente du verdict de la carte. */
export interface PendingCardPlay {
  /** Commande de pose dont le résultat décide du sort de la carte. */
  readonly commandId: number;
  readonly cardId: CardId;
  readonly hand: CardHand;
}

export const PendingCardPlaysResource = defineResource<PendingCardPlay[]>(
  "cards.pending-plays",
);
