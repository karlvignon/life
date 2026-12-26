import type { Card } from "@/server/src/content/cards/Card";
import type { CardId } from "@/server/src/content/cards/Card.type";
import {
  createCustomCard,
  customCardCost,
  type CustomCardDraft,
} from "@/server/src/content/cards/CustomCard";
import {
  BUILT_IN_CARDS,
  COLLECTION_SIZE,
  DECK_SIZE,
  deckHasOpener,
  deckIssues,
  type DeckIssue,
} from "@/server/src/content/deck";
import {
  createMatchContent,
  type MatchContent,
} from "@/server/src/content/matchContent";
import type { DeckScreenState } from "../Types/DeckScreen.type";
import { sameDeck } from "./DeckEditing";

/** Une carte de la collection, prête à dessiner. */
export interface DeckCardLine {
  readonly cardId: CardId;
  readonly label: string;
  /** Nom de sa famille. */
  readonly family: string;
  readonly color: number;
  readonly cost: number;
  readonly inDeck: boolean;
  /** Un clic l'ajoute au deck ou l'en retire. */
  readonly selectable: boolean;
  /** Carte créée par le joueur : il peut ne plus la garder. */
  readonly removable: boolean;
}

/** L'écran du deck, prêt à dessiner : que du texte et des couleurs. */
export interface DeckPresentation {
  readonly title: string;
  readonly subtitle: string;
  readonly gameTitle: string;
  readonly gameCards: ReadonlyArray<DeckCardLine>;
  readonly ownTitle: string;
  readonly ownCards: ReadonlyArray<DeckCardLine>;
  /** Ce qui empêche de garder ce deck, ou ce qu'il faut en savoir. */
  readonly hints: ReadonlyArray<string>;
  readonly save: { readonly label: string; readonly enabled: boolean };
}

const ISSUE_HINTS: Readonly<Record<DeckIssue, string>> = {
  empty: "Pick at least one card",
  "too-many-cards": `A deck holds ${DECK_SIZE} cards at most`,
  "duplicate-card": "A card can only be in the deck once",
  "unknown-card": "A card of this deck no longer exists",
};
export const NO_OPENER_HINT =
  "No opening card: you will start within a teammate's range";

/** Couleur d'une carte que le jeu ne sait plus faire. */
const UNPLAYABLE_COLOR = 0x4b5563;

let content: MatchContent | undefined;
/** Les cartes du jeu, résolues à la première lecture. */
const gameContent = () => (content ??= createMatchContent());

export function presentDeck(state: DeckScreenState): DeckPresentation {
  const { collection, deck, busy } = state;
  if (!collection) {
    return {
      title: "Deck",
      subtitle: busy ? "Loading your cards…" : "Your cards are not available",
      gameTitle: "",
      gameCards: [],
      ownTitle: "",
      ownCards: [],
      hints: [],
      save: { label: "Save deck", enabled: false },
    };
  }

  const { cards } = gameContent();
  const full = deck.length >= DECK_SIZE;
  const line = (
    cardId: CardId,
    card: Card | undefined,
    draft?: CustomCardDraft,
  ): DeckCardLine => {
    const inDeck = deck.includes(cardId);
    return {
      cardId,
      label: card?.label ?? draft?.label ?? cardId,
      family: card
        ? (cards.getFamily(card.familyId)?.label ?? "")
        : "Unplayable",
      color: card?.essence.color ?? UNPLAYABLE_COLOR,
      cost: card?.staminaCost ?? (draft ? customCardCost(draft) : 0),
      inDeck,
      // Une carte du deck se retire toujours ; une autre n'entre que s'il
      // reste de la place, et si le jeu sait encore la faire.
      selectable: !busy && (inDeck || (!full && card !== undefined)),
      removable: !busy && draft !== undefined,
    };
  };

  const issues = deckIssues(deck, collection.cards);
  const hints = issues.map((issue) => ISSUE_HINTS[issue]);
  if (deck.length > 0 && !deckHasOpener(deck)) hints.push(NO_OPENER_HINT);

  return {
    title: "Deck",
    subtitle: `${deck.length} / ${DECK_SIZE} cards`,
    gameTitle: "Game cards",
    gameCards: BUILT_IN_CARDS.map(({ id }) => line(id, cards.getCard(id))),
    ownTitle: `Your cards (${collection.cards.length} / ${COLLECTION_SIZE})`,
    ownCards: collection.cards.map((draft) =>
      line(draft.id, createdCard(draft), draft),
    ),
    hints,
    save: {
      label: "Save deck",
      enabled: !busy && issues.length === 0 && !sameDeck(deck, collection.deck),
    },
  };
}

/** La carte que ce dessin donne aujourd'hui ; rien si le jeu la refuse. */
function createdCard(draft: CustomCardDraft): Card | undefined {
  try {
    const check = gameContent().cards.checkCreatedCard(createCustomCard(draft));
    return check.accepted ? check.card : undefined;
  } catch {
    return undefined;
  }
}
