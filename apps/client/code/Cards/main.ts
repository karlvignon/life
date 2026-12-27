import type { CardDefinition, CardId } from "@/shared/content/cards/Card.type";
import { CellGridResource } from "../Core/Contracts/Cell.contract";
import { PlacementAimResource } from "../Core/Contracts/Placement.contract";
import { PlayerIdentityComponentType } from "../Core/Contracts/Player.contract";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { EssenceCatalogResource, PlantsBalanceResource } from "../Plants/main";
import { CardHandComponentType } from "./Components/CardHand.component";
import {
  CardCatalog,
  CardCatalogResource,
  type CardCatalogOptions,
} from "./Resources/CardCatalog.resource";
import {
  CardCommandQueue,
  CardCommandQueueResource,
} from "./Resources/CardCommandQueue.resource";
import { CardFacts } from "./Resources/CardFacts.resource";
import {
  type CardRules,
  CardRulesResource,
  createCardRules,
} from "./Resources/CardRules.resource";
import { CreatedCardsResource } from "./Resources/CreatedCards.resource";
import { createCardHand } from "./Utilities/CardHand";
import {
  CardCreator,
  CardCreatorResource,
} from "./Resources/CardCreator.resource";
import {
  CardSelection,
  CardSelectionResource,
} from "./Resources/CardSelection.resource";
import { CardUiEvents } from "./Resources/CardUiEvents.resource";
import { CardCreatorInputSystem } from "./Systems/CardCreatorInput.system";
import { CardPlayInputSystem } from "./Systems/CardPlayInput.system";
import { CardSelectionInputSystem } from "./Systems/CardSelectionInput.system";
import { CardSelectionResetSystem } from "./Systems/CardSelectionReset.system";

export interface CardsFeatureOptions extends CardCatalogOptions {
  /**
   * Cartes créées par les joueurs avant le lancement : ajoutées au catalogue
   * avec les mêmes contrôles qu'une carte créée en cours de partie.
   */
  readonly createdCards?: ReadonlyArray<CardDefinition>;
  /**
   * Cartes en main de chaque joueur au lancement ; par défaut, celles que
   * leur définition marque `inStartingHand`.
   */
  readonly initialHand?: ReadonlyArray<CardId>;
  /** Règles de partie au lancement ; coûts normaux par défaut. */
  readonly rules?: Partial<CardRules>;
}

/**
 * Ce que l'autorité et ses répliques savent toutes des cartes : le
 * catalogue, la main de chaque joueur, les règles de partie, la file des
 * commandes et les faits. Requiert Plants (essences) et Player (joueurs). Le
 * contrat de la feature est dans `README.md`.
 */
export function installCardsState(
  runtime: GameRuntime,
  {
    initialHand,
    createdCards = [],
    rules,
    ...options
  }: CardsFeatureOptions = {},
): void {
  CardFacts.install(runtime.world);
  const balance = runtime.world.resources.get(PlantsBalanceResource);
  const catalog = new CardCatalog(
    runtime.world.resources.get(EssenceCatalogResource),
    {
      birthShapeOf: (familyId) => balance.getBirthShape(familyId),
      ...options,
    },
  );
  for (const definition of createdCards) catalog.addCard(definition);
  const startingCards = resolveInitialHand(catalog, initialHand);
  const players = [...runtime.world.query(PlayerIdentityComponentType)];
  for (const [player] of players) {
    runtime.world.addComponent(
      player,
      CardHandComponentType,
      createCardHand(startingCards),
    );
  }
  runtime
    .addResource(CardCatalogResource, catalog)
    .addResource(CreatedCardsResource, [])
    .addResource(CardCommandQueueResource, new CardCommandQueue())
    .addResource(CardRulesResource, createCardRules(rules));
}

function resolveInitialHand(
  catalog: CardCatalog,
  cardIds?: ReadonlyArray<CardId>,
): ReadonlyArray<CardId> {
  if (!cardIds) {
    return catalog.cards
      .filter((card) => card.inStartingHand)
      .map(({ id }) => id);
  }
  for (const cardId of cardIds) {
    if (!catalog.getCard(cardId)) {
      throw new RangeError(`Unknown card in initial hand: ${cardId}`);
    }
  }
  return cardIds;
}

export {
  CardCatalogResource,
  CardCommandQueueResource,
  CardRulesResource,
  CreatedCardsResource,
};
export { CardHandComponentType } from "./Components/CardHand.component";
export type { CardCommand } from "./Resources/CardCommandQueue.resource";
export { CardFacts, type CardFactMap } from "./Resources/CardFacts.resource";
export type { CardRules } from "./Resources/CardRules.resource";
export {
  applyCards,
  applyCreatedCards,
  type CardHandReplica,
  type CardsReplica,
} from "./Storage/CardReplication";
export { CARDS_SYSTEMS } from "./SystemNames";
export { describeCardLabel } from "./Utilities/presentCard";
export {
  presentBehaviorCards,
  type BehaviorCardView,
} from "./Utilities/presentBehaviorCards";
export type { CardCatalogOptions };
export type { CardId } from "@/shared/content/cards/Card.type";

/**
 * Part cliente des cartes : la carte sélectionnée, le brouillon du créateur
 * et les entrées qui en font des commandes. À appeler après
 * `installCardsState`.
 */
export function registerCardsClient(runtime: GameRuntime): void {
  const catalog = runtime.world.resources.get(CardCatalogResource);
  const grid = runtime.world.resources.get(CellGridResource).geometry;
  CardUiEvents.install(runtime.world);
  const selection = new CardSelection(catalog.families[0], grid);
  runtime
    .addResource(CardSelectionResource, selection)
    // Vue en lecture de la sélection, pour qui partage le clic de pose.
    .addResource(PlacementAimResource, {
      get armed() {
        return selection.getSelectedCardId() !== null;
      },
    })
    .addResource(CardCreatorResource, new CardCreator())
    .addSystem(new CardSelectionInputSystem())
    .addSystem(new CardPlayInputSystem())
    .addSystem(new CardCreatorInputSystem())
    .addSystem(new CardSelectionResetSystem());
}

export { CardCreatorResource, CardSelectionResource };
export { CardUiEvents };
export type { CardIntentMap } from "./Types/CardUi.type";
