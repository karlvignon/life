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
import { cardLabelMessage, familyLabelMessage } from "../../Core/I18n/content";
import { literal, message, type Message } from "../../Core/I18n/Message";
import type { DeckScreenState } from "../Types/DeckScreen.type";
import { sameDeck } from "./DeckEditing";

/** Une carte de la collection, prête à dessiner. */
export interface DeckCardLine {
  readonly cardId: CardId;
  readonly label: Message;
  /** Nom de sa famille. */
  readonly family: Message;
  readonly color: number;
  readonly cost: number;
  readonly inDeck: boolean;
  /** Un clic l'ajoute au deck ou l'en retire. */
  readonly selectable: boolean;
  /** Carte créée par le joueur : il peut ne plus la garder. */
  readonly removable: boolean;
}

/** L'écran du deck, prêt à dessiner : que des messages et des couleurs. */
export interface DeckPresentation {
  readonly title: Message;
  readonly subtitle: Message;
  /** Titre des cartes du jeu ; `null` tant que la collection n'est pas là. */
  readonly gameTitle: Message | null;
  readonly gameCards: ReadonlyArray<DeckCardLine>;
  /** Titre des cartes créées ; `null` tant que la collection n'est pas là. */
  readonly ownTitle: Message | null;
  readonly ownCards: ReadonlyArray<DeckCardLine>;
  /** Ce qui empêche de garder ce deck, ou ce qu'il faut en savoir. */
  readonly hints: ReadonlyArray<Message>;
  readonly save: { readonly label: Message; readonly enabled: boolean };
}

const ISSUE_HINTS: Readonly<Record<DeckIssue, Message>> = {
  empty: message("deck:issue.empty"),
  "too-many-cards": message("deck:issue.tooManyCards", { maximum: DECK_SIZE }),
  "duplicate-card": message("deck:issue.duplicateCard"),
  "unknown-card": message("deck:issue.unknownCard"),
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
      title: message("deck:title"),
      subtitle: message(busy ? "deck:loading" : "deck:unavailable"),
      gameTitle: null,
      gameCards: [],
      ownTitle: null,
      ownCards: [],
      hints: [],
      save: { label: message("deck:save"), enabled: false },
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
      // Le nom d'une carte créée est celui que son joueur lui a donné.
      label: own
        ? literal(card?.label ?? own.label)
        : cardLabelMessage(cardId, card?.label ?? cardId),
      family: card
        ? familyLabelMessage(
            card.familyId,
            cards.getFamily(card.familyId)?.label ?? "",
          )
        : message("deck:card.unplayable"),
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
    title: message("deck:title"),
    subtitle: message("deck:size", {
      current: deck.length,
      maximum: DECK_SIZE,
    }),
    gameTitle: message("deck:gameCards.title"),
    gameCards: BUILT_IN_CARDS.map(({ id }) => line(id, cards.getCard(id))),
    ownTitle: message("deck:ownCards.title", {
      current: collection.cards.length,
      maximum: COLLECTION_SIZE,
    }),
    ownCards: collection.cards.map((own) =>
      line(own.id, createdCard(own), own),
    ),
    hints,
    save: {
      label: message("deck:save"),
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
