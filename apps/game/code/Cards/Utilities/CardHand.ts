import type { CardId } from "@/server/src/content/cards/Card.type";
import type { CardHandComponent } from "../Components/CardHand.component";

/** Main de départ : une carte donnée deux fois n'y figure qu'une fois. */
export function createCardHand(
  cardIds: Iterable<CardId> = [],
): CardHandComponent {
  return { cardIds: Object.freeze([...new Set(cardIds)]), revision: 0 };
}

export function isCardInHand(
  hand: Readonly<CardHandComponent>,
  cardId: CardId,
): boolean {
  return hand.cardIds.includes(cardId);
}
