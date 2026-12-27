import { createUiLayer } from "../Core/view";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { ControlsResource } from "@/client/code/Core/Runtime/ClientResources";
import { GAME_COMMANDS } from "@/client/code/Core/Types/Controls.type";
import { MapUiEvents } from "@/client/code/Map/main";
import { MapOverlayLayerResource } from "../Map/view";
import { CardCreatorRenderer } from "./Rendering/CardCreator.renderer";
import { CardSelectorRenderer } from "./Rendering/CardSelector.renderer";
import { PlacementPreviewRenderer } from "./Rendering/PlacementPreview.renderer";
import { CardCreatorViewResource } from "./Rendering/CardCreatorView.resource";
import { CardsViewResource } from "./Rendering/CardsView.resource";
import { createPlayNoticeTimer } from "@/client/code/Cards/Utilities/PlayNotice";
import { CardUiEvents } from "@/client/code/Cards/Resources/CardUiEvents.resource";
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
      playNotice: createPlayNoticeTimer(),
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
