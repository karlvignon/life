import type { Card } from "@/shared/content/cards/Card";
import { cardDraftCells } from "@/shared/content/cards/CustomCard";
import type { World } from "../../Core/ECS/World";
import type { CardHandComponent } from "../Components/CardHand.component";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import { isOwnCard } from "./CardHand";

/** Une carte de la main, avec ce que le joueur peut en faire. */
export interface HandCard {
  readonly card: Card;
  /** Le créateur sait la redessiner. */
  readonly editable: boolean;
  /**
   * Vrai pour une carte créée pendant la partie : elle peut être retirée.
   * Faux : le joueur est entré avec, elle est verrouillée.
   */
  readonly own: boolean;
}

/**
 * Cartes d'une main, dans son ordre. Une carte que le catalogue ne connaît
 * pas encore (sa définition n'est pas arrivée) est passée.
 */
export function handCards(
  world: World,
  hand: Readonly<CardHandComponent>,
): HandCard[] {
  const catalog = world.resources.get(CardCatalogResource);
  return hand.cardIds.flatMap((cardId) => {
    const card = catalog.getCard(cardId);
    if (!card) return [];
    return {
      card,
      editable: cardDraftCells(card) !== null,
      own: isOwnCard(hand, cardId),
    };
  });
}
