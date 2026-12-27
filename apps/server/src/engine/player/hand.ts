import type { CardId } from "@/shared/content/cards/Card.type";
import type { PlayerState } from "./player";

export function isInHand(
  player: Readonly<PlayerState>,
  cardId: CardId,
): boolean {
  return player.hand.includes(cardId);
}

/** Vrai pour une carte en main que le joueur a créée pendant cette partie. */
export function isOwnCard(
  player: Readonly<PlayerState>,
  cardId: CardId,
): boolean {
  return player.ownCards.includes(cardId);
}

/** Ajoute la carte en fin de main ; sans effet si elle y est déjà. */
export function addToHand(player: PlayerState, cardId: CardId): void {
  if (!isInHand(player, cardId)) player.hand = [...player.hand, cardId];
}

/**
 * Met en main une carte que le joueur vient de créer : à la place de
 * `replaced` si elle y est, en fin de main sinon.
 */
export function addOwnCard(
  player: PlayerState,
  cardId: CardId,
  replaced?: CardId,
): void {
  if (replaced !== undefined && isInHand(player, replaced)) {
    player.hand = player.hand.map((id) => (id === replaced ? cardId : id));
    player.ownCards = player.ownCards.filter((id) => id !== replaced);
  } else {
    addToHand(player, cardId);
  }
  player.ownCards = [...player.ownCards, cardId];
}

/** Retire la carte de la main ; sans effet si elle n'y est pas. */
export function removeFromHand(player: PlayerState, cardId: CardId): void {
  player.hand = player.hand.filter((id) => id !== cardId);
  player.ownCards = player.ownCards.filter((id) => id !== cardId);
}
