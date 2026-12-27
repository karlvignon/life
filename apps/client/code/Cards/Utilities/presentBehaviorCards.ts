import type { Card } from "@/shared/content/cards/Card";
import type { CardId } from "@/shared/content/cards/Card.type";
import { contentMessage, type Message } from "../../Core/I18n/Message";
import { presentGraft, type CardGraftViewData } from "./presentCard";

/** Une carte behavior du jeu : le modèle, pas ses exemplaires en main. */
export interface BehaviorCardView extends CardGraftViewData {
  readonly cardId: CardId;
  /** Effet du pouvoir, tel que l'affiche la carte. */
  readonly rulesText: Message;
}

/** Les cartes behavior parmi ces cartes, dans leur ordre. */
export function presentBehaviorCards(
  cards: ReadonlyArray<Card>,
): ReadonlyArray<BehaviorCardView> {
  return cards.flatMap((card) => {
    const graft = presentGraft(card);
    if (!graft || !card.graft) return [];
    const { id, rulesText } = card.graft.power;
    return [
      Object.freeze({
        ...graft,
        cardId: card.id,
        rulesText: contentMessage(`powers.${id}.rulesText`, rulesText),
      }),
    ];
  });
}
