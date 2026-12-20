import {
  CARD_DEFINITIONS,
  ESSENCE_DEFINITIONS as CORE_ESSENCE_DEFINITIONS,
} from "@/shared/cards/Card.catalog";
import { essenceCatalog } from "../Plants/Components/Essences/EssenceCatalog.component";
import { Card } from "./Model/Card";
import { CardFactory } from "./Factory/Card.factory";
import type {
  CardId,
  EssenceDefinition,
  EssenceFamilyId,
} from "./Types/CardUi.type";

const ALL_ESSENCE_DEFINITIONS: ReadonlyArray<EssenceDefinition> =
  CORE_ESSENCE_DEFINITIONS.map((definition) => ({
    id: definition.id,
    label: definition.label,
    essence: essenceCatalog.get(definition.defaultEssenceId),
  }));

const SELECTABLE_ESSENCE_FAMILY_IDS = new Set<EssenceFamilyId>([
  "mushroom",
  "flora",
  "tree",
]);

/** Essences visibles dans le créateur, sans réduire les catalogues métier. */
export const ESSENCE_DEFINITIONS: ReadonlyArray<EssenceDefinition> =
  Object.freeze(
    ALL_ESSENCE_DEFINITIONS.filter(({ id }) =>
      SELECTABLE_ESSENCE_FAMILY_IDS.has(id),
    ),
  );

export const DEFAULT_ESSENCE_DEFINITION = ESSENCE_DEFINITIONS[0]!;

const cardFactory = new CardFactory(ALL_ESSENCE_DEFINITIONS);

const ALL_CARDS: ReadonlyArray<Card> = CARD_DEFINITIONS.map((definition) =>
  cardFactory.create(definition),
);

export const CARDS: ReadonlyArray<Card> = Object.freeze(
  ALL_CARDS.filter((card) => SELECTABLE_ESSENCE_FAMILY_IDS.has(card.familyId)),
);

export function getEssenceDefinition(
  familyId: EssenceFamilyId,
): EssenceDefinition | undefined {
  return ESSENCE_DEFINITIONS.find(({ id }) => id === familyId);
}

export function getCard(cardId: CardId): Card | undefined {
  return CARDS.find(({ id }) => id === cardId);
}

export function getCardsForEssence(
  familyId: EssenceFamilyId,
): ReadonlyArray<Card> {
  return CARDS.filter((card) => card.familyId === familyId);
}

function validateResolvedCards(cards: ReadonlyArray<Card>): void {
  const ids = new Set<CardId>();
  for (const card of cards) {
    if (ids.has(card.id)) {
      throw new RangeError(`Duplicate card id: ${card.id}`);
    }
    if (!Number.isFinite(card.staminaCost) || card.staminaCost <= 0) {
      throw new RangeError(`Invalid stamina cost for card: ${card.id}`);
    }
    ids.add(card.id);
  }
}

validateResolvedCards(ALL_CARDS);
