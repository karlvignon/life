import type { CardId } from "@/shared/content/cards/Card.type";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import type { CardsUi } from "../Types/CardsUi.type";
import { HandCard } from "./hand-card";

interface CardHandProps {
  readonly ui: CardsUi;
  /**
   * Réglage de développement : retirer une carte behavior de la main. Absent
   * dans une partie sans panneau de debug : ces cartes y sont verrouillées.
   */
  readonly onRemoveBehavior?: (cardId: CardId) => void;
}

/**
 * La main du joueur actif. Elle ne décide rien : chaque geste part en
 * intention vers les systèmes de Cards.
 */
export function CardHand({ ui, onRemoveBehavior }: CardHandProps) {
  const t = useTranslate();
  const hand = useViewStore(ui.hand);
  const { events } = ui;
  return (
    // Trop de cartes pour la largeur : elles se recouvrent, sans rétrécir.
    <ul
      aria-label={t("cards:hand.label")}
      className="flex justify-center gap-2"
    >
      {hand.cards.map((card, index) => {
        const cardId = card.data.id;
        return (
          <HandCard
            key={cardId}
            card={card}
            selected={cardId === hand.selectedCardId}
            last={index === hand.cards.length - 1}
            onSelect={() => events.emit("card:select", { cardId })}
            onEdit={() => events.emit("card-creator:edit", { cardId })}
            onDiscard={
              card.own
                ? () => events.emit("card:discard", { cardId })
                : card.data.graft && onRemoveBehavior
                  ? () => onRemoveBehavior(cardId)
                  : undefined
            }
          />
        );
      })}
    </ul>
  );
}
