import type { CardId } from "@/shared/cards/Card.type";
import { SelectedPlayerResource } from "../../Core/Contracts/Player.contract";
import type { World } from "../../Core/ECS/World";
import {
  CardHandComponentType,
  type CardHandComponent,
} from "../Components/CardHand.component";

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

/** Ajoute la carte en fin de main ; false si elle y est déjà. */
export function addCardToHand(
  hand: CardHandComponent,
  cardId: CardId,
): boolean {
  if (isCardInHand(hand, cardId)) return false;
  hand.cardIds = Object.freeze([...hand.cardIds, cardId]);
  hand.revision++;
  return true;
}

/** Retire la carte de cet id ; false si elle n'est pas en main. */
export function removeCardFromHand(
  hand: CardHandComponent,
  cardId: CardId,
): boolean {
  if (!isCardInHand(hand, cardId)) return false;
  hand.cardIds = Object.freeze(hand.cardIds.filter((id) => id !== cardId));
  hand.revision++;
  return true;
}

/**
 * Main du joueur local actif. Pour l'interface seulement : une commande
 * désigne son joueur par `playerId`.
 */
export function selectedPlayerHand(world: World): CardHandComponent {
  return world.requireComponent(
    world.resources.get(SelectedPlayerResource).entity,
    CardHandComponentType,
  );
}
