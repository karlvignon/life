import { createUiLayer } from "../Core/view";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { ControlsResource } from "../Core/Runtime/RuntimeResources";
import { GAME_COMMANDS } from "../Core/Types/Controls.type";
import { MapUiEvents } from "../Map/main";
import { MapOverlayLayerResource } from "../Map/view";
import { CardCreatorRenderer } from "./Rendering/CardCreator.renderer";
import { CardSelectorRenderer } from "./Rendering/CardSelector.renderer";
import { PlacementPreviewRenderer } from "./Rendering/PlacementPreview.renderer";
import { CardCreatorViewResource } from "./Rendering/CardCreatorView.resource";
import { CardsViewResource } from "./Rendering/CardsView.resource";
import { CardUiEvents } from "./Resources/CardUiEvents.resource";
import { CardCreatorRenderSystem } from "./Systems/CardCreatorRender.system";
import { CardsRenderSystem } from "./Systems/CardsRender.system";

/** Main de cartes du joueur actif et aperçu de pose PixiJS. */
export function registerCardsView(runtime: GameRuntime): void {
  const world = runtime.world;
  const events = CardUiEvents.of(world);
  const overlay = world.resources.get(MapOverlayLayerResource);

  const layer = createUiLayer(runtime, "cardsLayer");
  const cardSelector = new CardSelectorRenderer(
    events,
    MapUiEvents.of(world),
    world.resources
      .get(ControlsResource)
      .getBinding(GAME_COMMANDS.rotatePlacementClockwise).label,
  );
  layer.addChild(cardSelector);

  const preview = new PlacementPreviewRenderer();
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
      renderedControlsRevision: -1,
      renderedScreenRevision: -1,
      playNoticeRemainingMs: 0,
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
  const modal = new CardCreatorRenderer(CardUiEvents.of(runtime.world));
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
