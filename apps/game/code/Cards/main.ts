import type { CardDefinition, CardId } from "@/shared/cards/Card.type";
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
import {
  CardCreator,
  CardCreatorResource,
} from "./Resources/CardCreator.resource";
import { CardFacts } from "./Resources/CardFacts.resource";
import {
  type CardRules,
  CardRulesResource,
  createCardRules,
} from "./Resources/CardRules.resource";
import {
  CardSelection,
  CardSelectionResource,
} from "./Resources/CardSelection.resource";
import { CardUiEvents } from "./Resources/CardUiEvents.resource";
import { CardCommandsSystem } from "./Systems/CardCommands.system";
import { CardCreatorInputSystem } from "./Systems/CardCreatorInput.system";
import { CardPlayInputSystem } from "./Systems/CardPlayInput.system";
import { CardSelectionInputSystem } from "./Systems/CardSelectionInput.system";
import { CardSelectionResetSystem } from "./Systems/CardSelectionReset.system";
import { createCardHand } from "./Utilities/CardHand";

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
 * Catalogue de cartes, main de chaque joueur, commandes et état d'interface
 * du joueur local. Requiert Plants (essences), Map (pose) et Player (joueurs,
 * stamina). Le contrat de la feature est dans `README.md`.
 */
export function registerCardsFeature(
  runtime: GameRuntime,
  {
    initialHand,
    createdCards = [],
    rules,
    ...options
  }: CardsFeatureOptions = {},
): void {
  CardUiEvents.install(runtime.world);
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
    .addResource(CardSelectionResource, new CardSelection(catalog.families[0]))
    .addResource(CardCreatorResource, new CardCreator())
    .addResource(CardCommandQueueResource, new CardCommandQueue())
    .addResource(CardRulesResource, createCardRules(rules))
    .addSystem(new CardSelectionInputSystem())
    .addSystem(new CardPlayInputSystem())
    .addSystem(new CardCreatorInputSystem())
    .addSystem(new CardCommandsSystem())
    .addSystem(new CardSelectionResetSystem());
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
  CardCreatorResource,
  CardRulesResource,
  CardSelectionResource,
};
export { CardHandComponentType } from "./Components/CardHand.component";
export type { CardCommand } from "./Resources/CardCommandQueue.resource";
export {
  CardFacts,
  type CardFactMap,
  type CardPlayRejection,
} from "./Resources/CardFacts.resource";
export type { CardRules } from "./Resources/CardRules.resource";
export { CARDS_SYSTEMS } from "./SystemNames";
export type { CardCatalogOptions };
export type { CardId } from "@/shared/cards/Card.type";
export { CardUiEvents };
export type { CardIntentMap } from "./Types/CardUi.type";
