import { CARD_DEFINITIONS } from "./cards/Card.catalog";
import type { CardDefinition, CardId } from "./cards/Card.type";
import { SELECTABLE_ESSENCE_FAMILY_IDS } from "./cards/CardCatalog";
import { isCardPlayableOn } from "./cards/CardPatterns";
import { getCardPower } from "./cards/CardPower";
import type { CustomCardCellDraft, CustomCardDraft } from "./cards/CustomCard";
import { BUILTIN_ESSENCE_DEFINITIONS } from "./catalogs/builtinEssences";
import type { EssenceId } from "./essences";
import type { GridKind } from "./map/grid";
import { GRID_KINDS } from "./map/mapGrid";

/**
 * Deck et collection d'un compte : ce qu'un joueur garde d'une partie à
 * l'autre. Le deck est la main avec laquelle il commence une partie ; la
 * collection, les cartes parmi lesquelles il le compose : celles du jeu et
 * celles qu'il a créées.
 */

/** Nombre de cartes d'un deck, au plus. */
export const DECK_SIZE = 8;
/** Nombre de cartes créées qu'un compte garde, au plus. */
export const COLLECTION_SIZE = 30;

/** Famille des cellules que la partie pose elle-même : hors de tout deck. */
const FIXTURE_FAMILY_ID = "fixture";

/**
 * Cartes du jeu que tout joueur peut mettre dans son deck. Une fixture n'en
 * est pas : le spawn de chacun est posé au lancement de la partie. Une carte
 * de loot non plus : elle se gagne sur la carte.
 */
export const BUILT_IN_CARDS: ReadonlyArray<CardDefinition> = Object.freeze(
  CARD_DEFINITIONS.filter(
    ({ familyId, loot }) =>
      !loot &&
      familyId !== FIXTURE_FAMILY_ID &&
      SELECTABLE_ESSENCE_FAMILY_IDS.includes(familyId),
  ),
);

/** Deck d'un compte qui n'en a jamais composé. */
export const DEFAULT_DECK: ReadonlyArray<CardId> = Object.freeze(
  BUILT_IN_CARDS.filter(({ inStartingHand }) => inStartingHand).map(
    ({ id }) => id,
  ),
);

/** Les cellules d'un dessin, dans le repère de la grille où il a été fait. */
export type CardDrawing = ReadonlyArray<CustomCardCellDraft>;

/**
 * Une carte créée, telle qu'un compte la garde : un dessin par type de
 * grille, comme une carte du jeu a un motif par type de grille. Elle n'a que
 * les dessins qui ont été faits : chacun l'est dans une partie, pour la
 * grille de cette partie.
 */
export interface CollectionCard {
  readonly id: CardId;
  readonly label: string;
  readonly drawings: Readonly<Partial<Record<GridKind, CardDrawing>>>;
}

/** Les types de grille pour lesquels cette carte a son propre dessin. */
export function drawnGridKinds(card: CollectionCard): ReadonlyArray<GridKind> {
  return GRID_KINDS.filter((kind) => card.drawings[kind] !== undefined);
}

/**
 * Le dessin de cette carte pour ce type de grille : le sien, à défaut un
 * dessin d'une seule cellule, qui vaut sur toute grille (comme pour une
 * carte du jeu, `cardPatternOf`). Rien si elle ne s'y joue pas.
 */
export function drawingOf(
  card: CollectionCard,
  gridKind: GridKind,
): CardDrawing | undefined {
  return (
    card.drawings[gridKind] ??
    GRID_KINDS.map((kind) => card.drawings[kind]).find(
      (cells) => cells?.length === 1,
    )
  );
}

/** Cette carte telle qu'une partie de ce type de grille la reçoit. */
export function collectionCardDraft(
  card: CollectionCard,
  gridKind: GridKind,
): CustomCardDraft | undefined {
  const cells = drawingOf(card, gridKind);
  return cells && { id: card.id, label: card.label, cells };
}

/** La carte que garde un compte depuis un dessin fait sur cette grille. */
export function collectionCardOf(
  draft: CustomCardDraft,
  gridKind: GridKind,
): CollectionCard {
  return {
    id: draft.id,
    label: draft.label,
    drawings: { [gridKind]: draft.cells },
  };
}

const KNOWN_ESSENCE_IDS: ReadonlySet<EssenceId> = new Set(
  BUILTIN_ESSENCE_DEFINITIONS.map(({ id }) => id),
);

/**
 * Cette carte gardée, sans ce que le jeu ne connaît plus : une essence
 * retirée laisse la cellule à l'essence type de sa famille, un pouvoir retiré
 * s'en va. Sans cela, une partie ne pourrait pas prendre la carte.
 */
export function withKnownContent(card: CollectionCard): CollectionCard {
  return {
    ...card,
    drawings: Object.fromEntries(
      drawnGridKinds(card).map((kind) => [
        kind,
        card.drawings[kind]!.map(({ essenceId, powerIds, ...cell }) => ({
          ...cell,
          ...(essenceId !== undefined &&
            KNOWN_ESSENCE_IDS.has(essenceId) && { essenceId }),
          ...(powerIds && {
            powerIds: powerIds.filter((id) => getCardPower(id) !== undefined),
          }),
        })),
      ]),
    ),
  };
}

export type DeckIssue =
  "empty" | "too-many-cards" | "duplicate-card" | "unknown-card";

/**
 * Raisons pour lesquelles ces cartes ne font pas un deck. Une carte est
 * connue si elle est du jeu ou de la collection du compte (`created`).
 */
export function deckIssues(
  cardIds: ReadonlyArray<CardId>,
  created: ReadonlyArray<CollectionCard>,
): ReadonlyArray<DeckIssue> {
  const issues: DeckIssue[] = [];
  if (cardIds.length === 0) issues.push("empty");
  if (cardIds.length > DECK_SIZE) issues.push("too-many-cards");
  if (new Set(cardIds).size !== cardIds.length) issues.push("duplicate-card");
  const known = knownCardIds(created);
  if (cardIds.some((cardId) => !known.has(cardId))) issues.push("unknown-card");
  return issues;
}

/** Le deck avec lequel un joueur entre en partie. */
export interface Deck {
  /** Sa main de départ, dans l'ordre. */
  readonly cardIds: ReadonlyArray<CardId>;
  /** Celles de ces cartes qu'il a créées : la partie ne les connaît pas. */
  readonly createdCards: ReadonlyArray<CollectionCard>;
}

/**
 * Le deck d'un compte, depuis ce qu'il a gardé (`saved`, `null` s'il n'en a
 * jamais composé) et sa collection. Une carte gardée qui n'existe plus (carte
 * supprimée, ou retirée du jeu) en sort ; s'il n'en reste aucune, c'est le
 * deck par défaut.
 */
export function resolveDeck(
  saved: ReadonlyArray<CardId> | null,
  created: ReadonlyArray<CollectionCard>,
): Deck {
  const known = knownCardIds(created);
  const kept = [...new Set(saved ?? [])]
    .filter((cardId) => known.has(cardId))
    .slice(0, DECK_SIZE);
  const cardIds = kept.length > 0 ? kept : DEFAULT_DECK;
  return {
    cardIds,
    createdCards: created.filter(({ id }) => cardIds.includes(id)),
  };
}

/** Ce qu'un deck apporte à une partie : une main, et ses cartes créées. */
export interface DeckEntry {
  readonly hand: ReadonlyArray<CardId>;
  readonly cards: ReadonlyArray<CustomCardDraft>;
}

/**
 * Ce deck tel qu'il entre dans une partie de ce type de grille. Une carte
 * sans motif ni dessin pour cette grille n'y entre pas : elle reste dans le
 * deck, pour les parties où elle se joue. Si aucune n'y entre, le joueur
 * commence avec le deck par défaut plutôt que sans carte.
 */
export function deckEntry(deck: Deck, gridKind: GridKind): DeckEntry {
  const cards = deck.createdCards.flatMap((card) => {
    const draft = collectionCardDraft(card, gridKind);
    return draft ? [draft] : [];
  });
  const playable = new Set([
    ...BUILT_IN_CARDS.filter((definition) =>
      isCardPlayableOn(definition, gridKind),
    ).map(({ id }) => id),
    ...cards.map(({ id }) => id),
  ]);
  const hand = deck.cardIds.filter((cardId) => playable.has(cardId));
  return hand.length > 0 ? { hand, cards } : { hand: DEFAULT_DECK, cards: [] };
}

function knownCardIds(created: ReadonlyArray<CollectionCard>): Set<CardId> {
  return new Set([
    ...BUILT_IN_CARDS.map(({ id }) => id),
    ...created.map(({ id }) => id),
  ]);
}
