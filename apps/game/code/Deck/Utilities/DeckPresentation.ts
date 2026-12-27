import type { Card } from "@/shared/content/cards/Card";
import type { CardId } from "@/shared/content/cards/Card.type";
import {
  createCustomCard,
  customCardCost,
} from "@/shared/content/cards/CustomCard";
import {
  BUILT_IN_CARDS,
  COLLECTION_SIZE,
  collectionCardDraft,
  DECK_SIZE,
  deckIssues,
  drawnGridKinds,
  type CollectionCard,
  type DeckIssue,
} from "@/shared/content/deck";
import type { GridKind } from "@/shared/content/map/grid";
import { DEFAULT_GRID_KIND } from "@/shared/content/map/mapGrid";
import {
  createMatchContent,
  type MatchContent,
} from "@/shared/content/matchContent";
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

/** Couleur d'une carte que le jeu ne sait plus faire. */
const UNPLAYABLE_COLOR = 0x4b5563;

const contents = new Map<GridKind, MatchContent>();
/** Les cartes du jeu sur ce type de grille, résolues à la première lecture. */
function gameContent(gridKind: GridKind = DEFAULT_GRID_KIND): MatchContent {
  let content = contents.get(gridKind);
  if (!content) {
    content = createMatchContent(undefined, [], gridKind);
    contents.set(gridKind, content);
  }
  return content;
}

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
    own?: CollectionCard,
  ): DeckCardLine => {
    const inDeck = deck.includes(cardId);
    return {
      cardId,
      label: card?.label ?? own?.label ?? cardId,
      family: card
        ? (cards.getFamily(card.familyId)?.label ?? "")
        : "Unplayable",
      color: card?.essence.color ?? UNPLAYABLE_COLOR,
      cost: card?.staminaCost ?? (own ? drawnCost(own) : 0),
      inDeck,
      // Une carte du deck se retire toujours ; une autre n'entre que s'il
      // reste de la place, et si le jeu sait encore la faire.
      selectable: !busy && (inDeck || (!full && card !== undefined)),
      removable: !busy && own !== undefined,
    };
  };

  const issues = deckIssues(deck, collection.cards);
  const hints = issues.map((issue) => ISSUE_HINTS[issue]);

  return {
    title: "Deck",
    subtitle: `${deck.length} / ${DECK_SIZE} cards`,
    gameTitle: "Game cards",
    gameCards: BUILT_IN_CARDS.map(({ id }) => line(id, cards.getCard(id))),
    ownTitle: `Your cards (${collection.cards.length} / ${COLLECTION_SIZE})`,
    ownCards: collection.cards.map((own) =>
      line(own.id, createdCard(own), own),
    ),
    hints,
    save: {
      label: "Save deck",
      enabled: !busy && issues.length === 0 && !sameDeck(deck, collection.deck),
    },
  };
}

/**
 * La carte que cette carte créée donne aujourd'hui, sous le premier de ses
 * dessins que le jeu sait faire ; rien s'il les refuse tous.
 */
function createdCard(own: CollectionCard): Card | undefined {
  for (const gridKind of drawnGridKinds(own)) {
    try {
      const check = gameContent(gridKind).cards.checkCreatedCard(
        createCustomCard(collectionCardDraft(own, gridKind)!, gridKind),
      );
      if (check.accepted) return check.card;
    } catch {
      // Ce dessin ne fait plus une carte : un autre le peut encore.
    }
  }
  return undefined;
}

/** Ce que coûte le premier dessin d'une carte que le jeu ne sait plus faire. */
function drawnCost(own: CollectionCard): number {
  const [gridKind] = drawnGridKinds(own);
  const draft = gridKind && collectionCardDraft(own, gridKind);
  return draft ? customCardCost(draft) : 0;
}
