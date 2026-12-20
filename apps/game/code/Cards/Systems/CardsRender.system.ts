import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { layoutUiLayer } from "../../Core/Rendering/UiLayer";
import {
  ControlsResource,
  ScreenSizeResource,
} from "../../Core/Runtime/RuntimeResources";
import { GAME_COMMANDS } from "../../Core/Types/Controls.type";
import { MapViewportResource } from "../../Map/main";
import { CardSelectionResource } from "../Resources/CardSelection.resource";
import { CardsViewResource } from "../Resources/CardsView.resource";

/** Synchronise les sélecteurs et l'aperçu de pose avec la sélection. */
export class CardsRenderSystem implements System {
  readonly name = "cards.render";
  readonly phase = SystemPhase.Render;
  readonly reads = [
    CardSelectionResource,
    ControlsResource,
    ScreenSizeResource,
    MapViewportResource,
  ] as const;
  readonly writes = [CardsViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(CardsViewResource);
    const selection = world.resources.get(CardSelectionResource);
    const controls = world.resources.get(ControlsResource);
    const screen = world.resources.get(ScreenSizeResource);
    let layoutNeeded = view.renderedScreenRevision !== screen.revision;

    if (view.renderedControlsRevision !== controls.revision) {
      view.cardSelector.syncRotationShortcut(
        controls.getBinding(GAME_COMMANDS.rotatePlacementClockwise).label,
      );
      view.renderedControlsRevision = controls.revision;
      layoutNeeded = true;
    }

    if (view.renderedSelectionRevision !== selection.revision) {
      const familyId = selection.getSelectedFamily().id;
      view.cardSelector.syncSelectedEssence(familyId);
      view.cardSelector.syncSelectedCard(selection.getSelectedCardId());
      view.cardSelector.syncRotation(
        selection.getPlacementRotation(),
        selection.getSelectedPlaceable() !== null,
      );
      view.essenceSelector.syncSelectedEssence(familyId);
      view.renderedSelectionRevision = selection.revision;
      layoutNeeded = true;
    }

    if (layoutNeeded) {
      layoutUiLayer(view.layer, screen);
      view.cardSelector.layoutWithinParent(screen);
      view.essenceSelector.layoutWithinParent(screen);
      view.renderedScreenRevision = screen.revision;
    }

    view.preview.syncPreview(
      selection.getPreviewPlaceable(),
      world.resources.get(MapViewportResource).cellSize,
    );
  }
}
