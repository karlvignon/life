import type { CardDefinition } from "@/shared/cards/Card.type";
import { PlayerIdentityComponentType } from "../Core/Contracts/Player.contract";
import { createUiLayer } from "../Core/Rendering/UiLayer";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  ControlsResource,
  GameBalanceResource,
  uiEvents,
} from "../Core/Runtime/RuntimeResources";
import { GAME_COMMANDS } from "../Core/Types/Controls.type";
import { MapOverlayLayerResource } from "../Map/main";
import { EssenceCatalogResource } from "../Plants/main";
import { CardHandComponentType } from "./Components/CardHand.component";
import type { Card } from "./Model/Card";
import { CardHand } from "./Model/CardHand";
import { CardCreatorRenderer } from "./Rendering/CardCreator.renderer";
import { CardSelectorRenderer } from "./Rendering/CardSelector.renderer";
import { PlaceablePreviewRenderer } from "./Rendering/PlaceablePreview.renderer";
import {
  CardCatalog,
  CardCatalogResource,
  type CardCatalogOptions,
} from "./Resources/CardCatalog.resource";
import {
  CardCreator,
  CardCreatorResource,
} from "./Resources/CardCreator.resource";
import { CardCreatorViewResource } from "./Resources/CardCreatorView.resource";
import {
  CardSelection,
  CardSelectionResource,
} from "./Resources/CardSelection.resource";
import { CardsViewResource } from "./Resources/CardsView.resource";
import { PendingCardPlaysResource } from "./Resources/PendingCardPlays.resource";
import { CardConsumptionSystem } from "./Systems/CardConsumption.system";
import { CardCreatorInputSystem } from "./Systems/CardCreatorInput.system";
import { CardCreatorRenderSystem } from "./Systems/CardCreatorRender.system";
import { CardsInputSystem } from "./Systems/CardsInput.system";
import { CardsRenderSystem } from "./Systems/CardsRender.system";
import type { CardId, CellCreatorEventMap } from "./Types/CardUi.type";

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
}

/**
 * Catalogue de cartes, main de chaque joueur, sélection et entrées du
 * créateur. Requiert les features Plants (essences), Map (commandes) et
 * Player (joueurs).
 */
export function registerCardsFeature(
  runtime: GameRuntime,
  { initialHand, createdCards = [], ...options }: CardsFeatureOptions = {},
): void {
  const balance = runtime.world.resources.get(GameBalanceResource);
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
      new CardHand(startingCards),
    );
  }
  runtime
    .addResource(CardCatalogResource, catalog)
    .addResource(CardSelectionResource, new CardSelection(catalog.families[0]))
    .addResource(CardCreatorResource, new CardCreator())
    .addResource(PendingCardPlaysResource, [])
    .addSystem(new CardsInputSystem())
    .addSystem(new CardConsumptionSystem())
    .addSystem(new CardCreatorInputSystem());
}

function resolveInitialHand(
  catalog: CardCatalog,
  cardIds?: ReadonlyArray<CardId>,
): ReadonlyArray<Card> {
  if (!cardIds) return catalog.cards.filter((card) => card.inStartingHand);
  return cardIds.map((cardId) => {
    const card = catalog.getCard(cardId);
    if (!card) throw new RangeError(`Unknown card in initial hand: ${cardId}`);
    return card;
  });
}

/** Main de cartes du joueur actif et aperçu de pose PixiJS. */
export function registerCardsView(runtime: GameRuntime): void {
  const world = runtime.world;
  const events = uiEvents<CellCreatorEventMap>(world);
  const overlay = world.resources.get(MapOverlayLayerResource);

  const layer = createUiLayer(runtime, "cardsLayer");
  const cardSelector = new CardSelectorRenderer(
    events,
    world.resources
      .get(ControlsResource)
      .getBinding(GAME_COMMANDS.rotatePlacementClockwise).label,
  );
  layer.addChild(cardSelector);

  const preview = new PlaceablePreviewRenderer();
  preview.visible = false;
  overlay.addChild(preview);

  runtime
    .addResource(CardsViewResource, {
      layer,
      cardSelector,
      preview,
      renderedHand: null,
      renderedHandRevision: -1,
      renderedSelectionRevision: -1,
      renderedBirthShapeRevision:
        world.resources.get(GameBalanceResource).birthShapeRevision,
      renderedControlsRevision: -1,
      renderedScreenRevision: -1,
    })
    .addSystem(new CardsRenderSystem())
    .addDisposable(() => {
      overlay.removeChild(preview);
      preview.destroy();
    });
}

/**
 * Modale du créateur de carte. À enregistrer après les autres vues : elle
 * recouvre tout l'écran tant qu'elle est ouverte.
 */
export function registerCardCreatorView(runtime: GameRuntime): void {
  const layer = createUiLayer(runtime, "cardCreatorLayer");
  const modal = new CardCreatorRenderer(
    uiEvents<CellCreatorEventMap>(runtime.world),
  );
  modal.visible = false;
  layer.addChild(modal);
  runtime
    .addResource(CardCreatorViewResource, {
      layer,
      modal,
      renderedRevision: -1,
      renderedScreenRevision: -1,
    })
    .addSystem(new CardCreatorRenderSystem());
}

export {
  CardCatalog,
  CardCatalogResource,
  CardCreator,
  CardCreatorResource,
  CardSelection,
  CardSelectionResource,
};
export {
  CardConsumptionSystem,
  CardCreatorInputSystem,
  CardCreatorRenderSystem,
  CardsInputSystem,
  CardsRenderSystem,
};
export {
  CardHandComponentType,
  selectedPlayerHand,
} from "./Components/CardHand.component";
export { Card } from "./Model/Card";
export { CardHand } from "./Model/CardHand";
export { Placeable, type PlaceableRotation } from "./Model/Placeable";
export type { CardCatalogOptions };
export type { CardId, EssenceFamilyId } from "@/shared/cards/Card.type";
