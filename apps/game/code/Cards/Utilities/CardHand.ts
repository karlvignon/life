import type { CardId } from "@/server/src/content/cards/Card.type";
import type { CardHandComponent } from "../Components/CardHand.component";

/** Main de départ : une carte donnée deux fois n'y figure qu'une fois. */
export function createCardHand(
  cardIds: Iterable<CardId> = [],
): CardHandComponent {
  return {
    cardIds: Object.freeze([...new Set(cardIds)]),
    ownCardIds: Object.freeze([]),
    revision: 0,
  };
}

/** Vrai pour une carte en main que le joueur a créée pendant cette partie. */
export function isOwnCard(
  hand: Readonly<CardHandComponent>,
  cardId: CardId,
): boolean {
  return hand.ownCardIds.includes(cardId);
}

export function isCardInHand(
  hand: Readonly<CardHandComponent>,
  cardId: CardId,
): boolean {
  return hand.cardIds.includes(cardId);
}
