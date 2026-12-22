import {
  CARD_DEFINITIONS,
  ESSENCE_DEFINITIONS,
} from "@/shared/cards/Card.catalog";
import type {
  CardDefinition,
  EssenceCatalogEntry,
} from "@/shared/cards/Card.type";
import { CARD_COST } from "@/shared/cards/CardCost";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { EssenceCatalog } from "../../Plants/main";
import {
  CardFactory,
  type BirthShapeResolver,
} from "../Definitions/CardFactory";
import type { Card } from "../Definitions/Card";
import type {
  CardId,
  EssenceFamily,
  EssenceFamilyId,
} from "../Types/CardUi.type";

/** Familles dont les cartes se jouent, sans réduire les catalogues métier. */
export const SELECTABLE_ESSENCE_FAMILY_IDS: ReadonlyArray<EssenceFamilyId> =
  Object.freeze(["mushroom", "flora", "tree", "fixture"]);

export interface CardCatalogOptions {
  readonly definitions?: ReadonlyArray<CardDefinition>;
  readonly families?: ReadonlyArray<EssenceCatalogEntry>;
  readonly selectableFamilyIds?: ReadonlyArray<EssenceFamilyId>;
  /** Forme de naissance courante ; celles de lancement par défaut. */
  readonly birthShapeOf?: BirthShapeResolver;
}

/**
 * Cartes et familles jouables. Les cartes déclarées sont résolues une fois au
 * démarrage ; celles que les joueurs créent s'y ajoutent en cours de partie.
 */
export class CardCatalog {
  readonly families: ReadonlyArray<EssenceFamily>;
  private readonly factory: CardFactory;
  private readonly playableCards: Card[];
  private readonly cardsById: Map<CardId, Card>;

  constructor(essences: EssenceCatalog, options: CardCatalogOptions = {}) {
    const selectable = new Set(
      options.selectableFamilyIds ?? SELECTABLE_ESSENCE_FAMILY_IDS,
    );
    const allFamilies: EssenceFamily[] = (
      options.families ?? ESSENCE_DEFINITIONS
    ).map((entry) => {
      const essence = essences.get(entry.defaultEssenceId);
      return Object.freeze({
        id: entry.id,
        label: entry.label,
        essence,
        creatable: entry.creatable ?? true,
        assignableEssences: Object.freeze(
          essences
            .values()
            .filter(
              (candidate) =>
                candidate.assignable &&
                candidate.familyId === essence.familyId &&
                candidate.id !== essence.id,
            ),
        ),
      });
    });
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
    this.factory = factory;
    this.playableCards = allCards.filter((card) =>
      selectable.has(card.familyId),
    );
    this.cardsById = new Map(this.playableCards.map((card) => [card.id, card]));
    Object.freeze(this);
  }

  get cards(): ReadonlyArray<Card> {
    return this.playableCards;
  }

  /** Familles qu'un joueur peut choisir en créant une carte. */
  get creatableFamilies(): ReadonlyArray<EssenceFamily> {
    return this.families.filter(({ creatable }) => creatable);
  }

  /**
   * Ajoute une carte créée en cours de partie, avec les mêmes contrôles
   * qu'au démarrage. Chacune de ses cases porte l'essence type ou une essence
   * assignable d'une famille ouverte à la création.
   */
  addCard(definition: CardDefinition): Card {
    if (!this.getFamily(definition.familyId)?.creatable) {
      throw new RangeError(
        `Family ${definition.familyId} is not open to card creation`,
      );
    }
    if (this.cardsById.has(definition.id)) {
      throw new RangeError(`Duplicate card id: ${definition.id}`);
    }
    const card = this.factory.create(definition);
    const creatableEssenceIds = new Set(
      this.creatableFamilies.flatMap(({ essence, assignableEssences }) => [
        essence.id,
        ...assignableEssences.map(({ id }) => id),
      ]),
    );
    for (const { essence } of card.pattern.getCells()) {
      if (!creatableEssenceIds.has(essence.id)) {
        throw new RangeError(
          `Card ${definition.id}: essence ${essence.id} is not open to card creation`,
        );
      }
    }
    assertWithinMaximumCost(card);
    this.playableCards.push(card);
    this.cardsById.set(card.id, card);
    return card;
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
    assertWithinMaximumCost(card);
    ids.add(card.id);
  }
}

function assertWithinMaximumCost(card: Card): void {
  if (card.staminaCost > CARD_COST.maximum) {
    throw new RangeError(
      `Card ${card.id} costs ${card.staminaCost}, above the maximum of ${CARD_COST.maximum}`,
    );
  }
}

export const CardCatalogResource = defineResource<CardCatalog>("cards.catalog");
