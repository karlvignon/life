import { ArrowLeft, LoaderCircle } from "lucide-react";
import type { CardId } from "@/shared/content/cards/Card.type";
import type { Message } from "@/client/code/Core/I18n/Message";
import type { DeckScreenState } from "@/client/code/Deck/Types/DeckScreen.type";
import {
  presentDeck,
  type DeckCardLine,
} from "@/client/code/Deck/Utilities/DeckPresentation";
import { Notice } from "@/game-v2/code/Core/components/notice";
import { Panel } from "@/game-v2/code/Core/components/panel";
import { ScreenFrame } from "@/game-v2/code/Core/components/screen-frame";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { Button } from "@/game-v2/code/ui/button";
import { DeckCardTile } from "./deck-card-tile";

interface DeckScreenProps {
  readonly state: DeckScreenState;
  readonly onToggleCard: (cardId: CardId) => void;
  readonly onRemoveCard: (cardId: CardId) => void;
  readonly onSave: () => void;
  readonly onBack: () => void;
}

/** La composition du deck, parmi les cartes du jeu et celles du joueur. */
export function DeckScreen({
  state,
  onToggleCard,
  onRemoveCard,
  onSave,
  onBack,
}: DeckScreenProps) {
  const t = useTranslate();
  const deck = presentDeck(state);
  const isLoading = state.collection === null && state.busy;

  const renderCards = (
    title: Message | null,
    cards: ReadonlyArray<DeckCardLine>,
    empty?: string,
  ) =>
    title && (
      <Panel className="grid gap-4">
        <h2 className="text-sm font-semibold tracking-wide text-primary uppercase">
          {t(title)}
        </h2>
        {cards.length === 0 && empty !== undefined ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3">
            {cards.map((card) => (
              <DeckCardTile
                key={card.cardId}
                card={card}
                onToggle={() => onToggleCard(card.cardId)}
                onRemove={() => onRemoveCard(card.cardId)}
              />
            ))}
          </div>
        )}
      </Panel>
    );

  return (
    <ScreenFrame
      title={t(deck.title)}
      subtitle={t(deck.subtitle)}
      actions={
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft aria-hidden />
          {t("deck:back")}
        </Button>
      }
    >
      {state.notice && <Notice>{t(state.notice)}</Notice>}
      {isLoading && (
        <LoaderCircle
          className="size-8 animate-spin self-center text-primary"
          aria-hidden
        />
      )}
      {renderCards(deck.gameTitle, deck.gameCards)}
      {renderCards(deck.ownTitle, deck.ownCards, t("deck:ownCards.empty"))}
      {state.collection && (
        <div className="flex flex-wrap items-center justify-end gap-4">
          <ul className="mr-auto grid gap-1 text-sm text-warning">
            {deck.hints.map((hint, index) => (
              <li key={index}>{t(hint)}</li>
            ))}
          </ul>
          <Button
            size="lg"
            className="h-10 px-6"
            disabled={!deck.save.enabled}
            onClick={onSave}
          >
            {t(deck.save.label)}
          </Button>
        </div>
      )}
    </ScreenFrame>
  );
}
