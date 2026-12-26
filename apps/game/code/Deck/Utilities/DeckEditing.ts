import type { CardId } from "@/server/src/content/cards/Card.type";
import { DECK_SIZE } from "@/server/src/content/deck";

/**
 * Le deck avec cette carte en plus, ou en moins si elle y était. Une carte
 * de trop n'y entre pas : le deck revient tel quel.
 */
export function toggleDeckCard(
  deck: ReadonlyArray<CardId>,
  cardId: CardId,
): ReadonlyArray<CardId> {
  if (deck.includes(cardId)) return deck.filter((id) => id !== cardId);
  return deck.length < DECK_SIZE ? [...deck, cardId] : deck;
}

/** Vrai si ces deux decks ont les mêmes cartes dans le même ordre. */
export function sameDeck(
  left: ReadonlyArray<CardId>,
  right: ReadonlyArray<CardId>,
): boolean {
  return (
    left.length === right.length &&
    left.every((cardId, index) => cardId === right[index])
  );
}
