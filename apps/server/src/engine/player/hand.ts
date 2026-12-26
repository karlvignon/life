import type { CardId } from "../../content/cards/Card.type";
import type { PlayerState } from "./player";

export function isInHand(
  player: Readonly<PlayerState>,
  cardId: CardId,
): boolean {
  return player.hand.includes(cardId);
}

/** Ajoute la carte en fin de main ; sans effet si elle y est déjà. */
export function addToHand(player: PlayerState, cardId: CardId): void {
  if (!isInHand(player, cardId)) player.hand = [...player.hand, cardId];
}

/** Retire la carte de la main ; sans effet si elle n'y est pas. */
export function removeFromHand(player: PlayerState, cardId: CardId): void {
  player.hand = player.hand.filter((id) => id !== cardId);
}
