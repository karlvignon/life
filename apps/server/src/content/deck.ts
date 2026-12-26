import { BLIND_SEEDING_BEHAVIOR_ID } from "./behaviors";
import { CARD_DEFINITIONS } from "./cards/Card.catalog";
import type { CardDefinition, CardId } from "./cards/Card.type";
import { SELECTABLE_ESSENCE_FAMILY_IDS } from "./cards/CardCatalog";
import type { CustomCardDraft } from "./cards/CustomCard";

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

/** Cartes du jeu que tout joueur peut mettre dans son deck. */
export const BUILT_IN_CARDS: ReadonlyArray<CardDefinition> = Object.freeze(
  CARD_DEFINITIONS.filter(({ familyId }) =>
    SELECTABLE_ESSENCE_FAMILY_IDS.includes(familyId),
  ),
);

/** Deck d'un compte qui n'en a jamais composé. */
export const DEFAULT_DECK: ReadonlyArray<CardId> = Object.freeze(
  BUILT_IN_CARDS.filter(({ inStartingHand }) => inStartingHand).map(
    ({ id }) => id,
  ),
);

export type DeckIssue =
  "empty" | "too-many-cards" | "duplicate-card" | "unknown-card";

/**
 * Raisons pour lesquelles ces cartes ne font pas un deck. Une carte est
 * connue si elle est du jeu ou de la collection du compte (`created`).
 */
export function deckIssues(
  cardIds: ReadonlyArray<CardId>,
  created: ReadonlyArray<CustomCardDraft>,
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
  readonly createdCards: ReadonlyArray<CustomCardDraft>;
}

/**
 * Le deck d'un compte, depuis ce qu'il a gardé (`saved`, `null` s'il n'en a
 * jamais composé) et sa collection. Une carte gardée qui n'existe plus (carte
 * supprimée, ou retirée du jeu) en sort ; s'il n'en reste aucune, c'est le
 * deck par défaut.
 */
export function resolveDeck(
  saved: ReadonlyArray<CardId> | null,
  created: ReadonlyArray<CustomCardDraft>,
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

/**
 * Vrai si une carte du deck se pose sans alliée à portée : sans elle, le
 * joueur ne peut commencer que dans la portée d'un coéquipier.
 */
export function deckHasOpener(cardIds: ReadonlyArray<CardId>): boolean {
  return BUILT_IN_CARDS.some(
    ({ id, behaviors = [] }) =>
      cardIds.includes(id) &&
      behaviors.some(
        ({ id: behaviorId }) => behaviorId === BLIND_SEEDING_BEHAVIOR_ID,
      ),
  );
}

function knownCardIds(created: ReadonlyArray<CustomCardDraft>): Set<CardId> {
  return new Set([
    ...BUILT_IN_CARDS.map(({ id }) => id),
    ...created.map(({ id }) => id),
  ]);
}
