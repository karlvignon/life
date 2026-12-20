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
import { CardSelectorRenderer } from "./Rendering/CardSelector.renderer";
import { EssenceSelectorRenderer } from "./Rendering/EssenceSelector.renderer";
import { PlaceablePreviewRenderer } from "./Rendering/PlaceablePreview.renderer";
import {
  CardCatalog,
  CardCatalogResource,
  type CardCatalogOptions,
} from "./Resources/CardCatalog.resource";
import {
  CardSelection,
  CardSelectionResource,
} from "./Resources/CardSelection.resource";
import { CardsViewResource } from "./Resources/CardsView.resource";
import { CardsInputSystem } from "./Systems/CardsInput.system";
import { CardsRenderSystem } from "./Systems/CardsRender.system";
import type { CellCreatorEventMap } from "./Types/CardUi.type";

/**
 * Catalogue de cartes, sélection et entrées du créateur. Requiert les
 * features Plants (essences), Map (commandes) et Player (joueur actif).
 */
export function registerCardsFeature(
  runtime: GameRuntime,
  options: CardCatalogOptions = {},
): void {
  const balance = runtime.world.resources.get(GameBalanceResource);
  const catalog = new CardCatalog(
    runtime.world.resources.get(EssenceCatalogResource),
    {
      birthShapeOf: (familyId) => balance.getBirthShape(familyId),
      ...options,
    },
  );
  runtime
    .addResource(CardCatalogResource, catalog)
    .addResource(CardSelectionResource, new CardSelection(catalog.families[0]))
    .addSystem(new CardsInputSystem());
}

/** Main de cartes, sélecteur d'essence et aperçu de pose PixiJS. */
export function registerCardsView(runtime: GameRuntime): void {
  const world = runtime.world;
  const catalog = world.resources.get(CardCatalogResource);
  const events = uiEvents<CellCreatorEventMap>(world);
  const overlay = world.resources.get(MapOverlayLayerResource);

  const layer = createUiLayer(runtime, "cardsLayer");
  const cardSelector = new CardSelectorRenderer(
    catalog.cards,
    events,
    world.resources
      .get(ControlsResource)
      .getBinding(GAME_COMMANDS.rotatePlacementClockwise).label,
  );
  const essenceSelector = new EssenceSelectorRenderer(catalog.families, events);
  layer.addChild(cardSelector, essenceSelector);

  const preview = new PlaceablePreviewRenderer();
  preview.visible = false;
  overlay.addChild(preview);

  runtime
    .addResource(CardsViewResource, {
      layer,
      cardSelector,
      essenceSelector,
      preview,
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

export {
  CardCatalog,
  CardCatalogResource,
  CardSelection,
  CardSelectionResource,
};
export { CardsInputSystem, CardsRenderSystem };
export { Card } from "./Model/Card";
export { Placeable, type PlaceableRotation } from "./Model/Placeable";
export type { CardCatalogOptions };
export type { CardId, EssenceFamilyId } from "@/shared/cards/Card.type";
