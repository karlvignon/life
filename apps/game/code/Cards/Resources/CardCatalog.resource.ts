import {
  CARD_DEFINITIONS,
  ESSENCE_DEFINITIONS,
} from "@/shared/cards/Card.catalog";
import type {
  CardDefinition,
  EssenceCatalogEntry,
} from "@/shared/cards/Card.type";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { EssenceCatalog } from "../../Plants/main";
import { CardFactory, type BirthShapeResolver } from "../Factory/Card.factory";
import type { Card } from "../Model/Card";
import type {
  CardId,
  EssenceFamily,
  EssenceFamilyId,
} from "../Types/CardUi.type";

/** Familles visibles dans le créateur, sans réduire les catalogues métier. */
export const SELECTABLE_ESSENCE_FAMILY_IDS: ReadonlyArray<EssenceFamilyId> =
  Object.freeze(["mushroom", "flora", "tree"]);

export interface CardCatalogOptions {
  readonly definitions?: ReadonlyArray<CardDefinition>;
  readonly families?: ReadonlyArray<EssenceCatalogEntry>;
  readonly selectableFamilyIds?: ReadonlyArray<EssenceFamilyId>;
  /** Forme de naissance courante ; celles de lancement par défaut. */
  readonly birthShapeOf?: BirthShapeResolver;
}

/** Cartes et familles jouables, résolues une fois au démarrage. */
export class CardCatalog {
  readonly families: ReadonlyArray<EssenceFamily>;
  readonly cards: ReadonlyArray<Card>;
  private readonly cardsById: ReadonlyMap<CardId, Card>;

  constructor(essences: EssenceCatalog, options: CardCatalogOptions = {}) {
    const selectable = new Set(
      options.selectableFamilyIds ?? SELECTABLE_ESSENCE_FAMILY_IDS,
    );
    const allFamilies: EssenceFamily[] = (
      options.families ?? ESSENCE_DEFINITIONS
    ).map((entry) =>
      Object.freeze({
        id: entry.id,
        label: entry.label,
        essence: essences.get(entry.defaultEssenceId),
      }),
    );
    const factory = new CardFactory(
      allFamilies,
      essences,
      options.birthShapeOf,
    );
    const allCards = (options.definitions ?? CARD_DEFINITIONS).map(
      (definition) => factory.create(definition),
    );
    validateCards(allCards);

    this.families = Object.freeze(
      allFamilies.filter(({ id }) => selectable.has(id)),
    );
    if (this.families.length === 0) {
      throw new RangeError("card catalog needs at least one selectable family");
    }
    this.cards = Object.freeze(
      allCards.filter((card) => selectable.has(card.familyId)),
    );
    this.cardsById = new Map(this.cards.map((card) => [card.id, card]));
    Object.freeze(this);
  }

  getCard(cardId: CardId): Card | undefined {
    return this.cardsById.get(cardId);
  }

  getFamily(familyId: EssenceFamilyId): EssenceFamily | undefined {
    return this.families.find(({ id }) => id === familyId);
  }

  getCardsForFamily(familyId: EssenceFamilyId): ReadonlyArray<Card> {
    return this.cards.filter((card) => card.familyId === familyId);
  }
}

function validateCards(cards: ReadonlyArray<Card>): void {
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

export const CardCatalogResource = defineResource<CardCatalog>("cards.catalog");
