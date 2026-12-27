import { CardUiEvents } from "@/client/code/Cards/Resources/CardUiEvents.resource";
import type { PlayNotice } from "@/client/code/Cards/Utilities/PlayNotice";
import { createPlayNoticeTimer } from "@/client/code/Cards/Utilities/PlayNotice";
import type { CardCreatorViewData } from "@/client/code/Cards/Utilities/presentCardCreator";
import { ControlsResource } from "@/client/code/Core/Runtime/ClientResources";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { GAME_COMMANDS } from "@/client/code/Core/Types/Controls.type";
import { MapUiEvents, MapViewportResource } from "@/client/code/Map/main";
import { ViewStore } from "../Core/Utilities/ViewStore";
import { StageResource } from "../Core/view";
import { PlacementPreviewRenderer } from "./Rendering/PlacementPreview.renderer";
import { CardsViewResource } from "./Resources/CardsView.resource";
import { CardCreatorRenderSystem } from "./Systems/CardCreatorRender.system";
import { CardsRenderSystem } from "./Systems/CardsRender.system";
import type { CardHandViewModel, CardsUi } from "./Types/CardsUi.type";

/**
 * Main de cartes du joueur actif, aperçu de pose dans la scène et créateur
 * de carte. Rend ce que l'interface lit et peut demander ; `CardHand`,
 * `HandControls`, `PlayNotice` et `CardCreatorDialog` le dessinent.
 */
export function registerCardsView(runtime: GameRuntime): CardsUi {
  const world = runtime.world;
  const stage = world.resources.get(StageResource);
  const preview = new PlacementPreviewRenderer(
    world.resources.get(MapViewportResource).display,
  );
  stage.scene.add(preview.object);

  const ui: CardsUi = {
    hand: new ViewStore<CardHandViewModel>({
      cards: [],
      selectedCardId: null,
      rotation: 0,
      rotationShortcut: world.resources
        .get(ControlsResource)
        .getBinding(GAME_COMMANDS.rotatePlacementClockwise).label,
    }),
    notice: new ViewStore<PlayNotice | null>(null),
    creator: new ViewStore<CardCreatorViewData | null>(null),
    events: CardUiEvents.of(world),
    mapEvents: MapUiEvents.of(world),
  };

  runtime
    .addResource(CardsViewResource, {
      ui,
      preview,
      renderedHand: null,
      renderedHandRevision: -1,
      renderedSelectionRevision: -1,
      renderedControlsRevision: -1,
      renderedCreatorRevision: -1,
      playNotice: createPlayNoticeTimer(),
    })
    .addSystem(new CardsRenderSystem())
    .addSystem(new CardCreatorRenderSystem())
    .addDisposable(() => {
      stage.scene.remove(preview.object);
      preview.destroy();
    });
  return ui;
}

export { CardCreatorDialog } from "./components/card-creator-dialog";
export { CardHand } from "./components/card-hand";
export { HandControls } from "./components/hand-controls";
export { PlayNotice } from "./components/play-notice";
export type { CardsUi } from "./Types/CardsUi.type";
