import { MAXIMUM_CARD_CAPACITY } from "../loots";
import { parseCardCopyId } from "./CardCopy";
import { CARD_DEFINITIONS, ESSENCE_DEFINITIONS } from "./Card.catalog";
import type { CardDefinition, EssenceCatalogEntry } from "./Card.type";
import { CARD_COST } from "./CardCost";
import { cardPatternOf, isCardPlayableOn } from "./CardPatterns";
import type { GridKind } from "../map/grid";
import { DEFAULT_GRID_KIND } from "../map/mapGrid";
import type { EssenceCatalog } from "../catalogs/EssenceCatalog";
import { CardFactory, type BirthShapeResolver } from "./CardFactory";
import type { Card } from "./Card";
import type {
  CardId,
  EssenceFamily,
  EssenceFamilyId,
} from "./CardCatalog.type";

/** Familles dont les cartes se jouent, sans réduire les catalogues métier. */
export const SELECTABLE_ESSENCE_FAMILY_IDS: ReadonlyArray<EssenceFamilyId> =
  Object.freeze(["mushroom", "flora", "tree", "fixture"]);

export interface CardCatalogOptions {
  readonly definitions?: ReadonlyArray<CardDefinition>;
  readonly families?: ReadonlyArray<EssenceCatalogEntry>;
  readonly selectableFamilyIds?: ReadonlyArray<EssenceFamilyId>;
  /** Forme de naissance courante ; celles de lancement par défaut. */
  readonly birthShapeOf?: BirthShapeResolver;
  /**
   * Type de grille de la partie ; carrée par défaut. Une carte déclarée sans
   * motif pour ce type n'entre pas au catalogue : elle n'y est pas jouable.
   */
  readonly gridKind?: GridKind;
}

/** Pourquoi une carte créée n'entre pas au catalogue. */
export type CreatedCardIssue =
  | "family-not-allowed"
  | "id-taken"
  | "essence-not-allowed"
  | "over-budget"
  | "invalid";

export type CreatedCardCheck =
  | { readonly accepted: true; readonly card: Card }
  | {
      readonly accepted: false;
      readonly issue: CreatedCardIssue;
      readonly message: string;
    };

/**
 * Cartes et familles jouables sur un type de grille. Les cartes déclarées
 * sont résolues une fois au démarrage ; celles que les joueurs créent s'y
 * ajoutent en cours de partie.
 */
export class CardCatalog {
  readonly families: ReadonlyArray<EssenceFamily>;
  readonly gridKind: GridKind;
  private readonly factory: CardFactory;
  private readonly essences: EssenceCatalog;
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
    const gridKind = options.gridKind ?? DEFAULT_GRID_KIND;
    const factory = new CardFactory(
      allFamilies,
      essences,
      options.birthShapeOf,
      gridKind,
    );
    const allCards = (options.definitions ?? CARD_DEFINITIONS)
      .filter((definition) => isCardPlayableOn(definition, gridKind))
      .map((definition) => factory.create(definition));
    validateCards(allCards);

    this.families = Object.freeze(
      allFamilies.filter(({ id }) => selectable.has(id)),
    );
    if (this.families.length === 0) {
      throw new RangeError("card catalog needs at least one selectable family");
    }
    this.gridKind = gridKind;
    this.factory = factory;
    this.essences = essences;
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
   * Une carte créée peut-elle entrer au catalogue ? Mêmes contrôles qu'au
   * démarrage, sans rien modifier : chacune de ses cases porte l'essence type
   * ou une essence assignable d'une famille ouverte à la création.
   */
  checkCreatedCard(definition: CardDefinition): CreatedCardCheck {
    const refuse = (
      issue: CreatedCardIssue,
      message: string,
    ): CreatedCardCheck => ({ accepted: false, issue, message });
    if (!this.getFamily(definition.familyId)?.creatable) {
      return refuse(
        "family-not-allowed",
        `Family ${definition.familyId} is not open to card creation`,
      );
    }
    if (this.cardsById.has(definition.id)) {
      return refuse("id-taken", `Duplicate card id: ${definition.id}`);
    }
    if (!isCardPlayableOn(definition, this.gridKind)) {
      return refuse(
        "invalid",
        `Card ${definition.id} has no pattern for a ${this.gridKind} grid`,
      );
    }
    const pattern = cardPatternOf(definition, this.gridKind);
    for (const { essenceId } of pattern?.cells ?? []) {
      if (essenceId !== undefined && !this.essences.has(essenceId)) {
        return refuse("essence-not-allowed", `Unknown essence: ${essenceId}`);
      }
    }
    let card: Card;
    try {
      card = this.factory.create(definition);
    } catch (error) {
      return refuse(
        "invalid",
        error instanceof Error ? error.message : String(error),
      );
    }
    const creatableEssenceIds = new Set(
      this.creatableFamilies.flatMap(({ essence, assignableEssences }) => [
        essence.id,
        ...assignableEssences.map(({ id }) => id),
      ]),
    );
    for (const { essence } of card.pattern.getCells()) {
      if (!creatableEssenceIds.has(essence.id)) {
        return refuse(
          "essence-not-allowed",
          `Card ${definition.id}: essence ${essence.id} is not open to card creation`,
        );
      }
    }
    if (card.staminaCost > CARD_COST.maximum) {
      return refuse("over-budget", overBudgetMessage(card));
    }
    return { accepted: true, card };
  }

  /**
   * Ajoute une carte créée en cours de partie, après `checkCreatedCard`.
   * Lève une erreur si elle est refusée.
   */
  addCard(definition: CardDefinition): Card {
    const check = this.checkCreatedCard(definition);
    if (!check.accepted) throw new RangeError(check.message);
    this.playableCards.push(check.card);
    this.cardsById.set(check.card.id, check.card);
    return check.card;
  }

  /**
   * Une carte du jeu ou de la partie. L'identifiant d'un exemplaire de carte
   * behavior (`CardCopy`) suffit à le refaire : il ne figure pas dans `cards`,
   * qui ne liste que les modèles.
   */
  getCard(cardId: CardId): Card | undefined {
    const known = this.cardsById.get(cardId);
    if (known) return known;
    const copy = parseCardCopyId(cardId);
    const model = copy && this.cardsById.get(copy.modelId);
    if (!model?.graft || copy!.capacity > MAXIMUM_CARD_CAPACITY) return;
    const card = model.copy(cardId, copy!.capacity);
    this.cardsById.set(cardId, card);
    return card;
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
    throw new RangeError(overBudgetMessage(card));
  }
}

function overBudgetMessage(card: Card): string {
  return `Card ${card.id} costs ${card.staminaCost}, above the maximum of ${CARD_COST.maximum}`;
}
