import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { layoutUiLayer } from "../../Core/Rendering/UiLayer";
import {
  ControlsResource,
  GameBalanceResource,
  ScreenSizeResource,
} from "../../Core/Runtime/RuntimeResources";
import { GAME_COMMANDS } from "../../Core/Types/Controls.type";
import { MapViewportResource } from "../../Map/main";
import {
  CardHandComponentType,
  selectedPlayerHand,
} from "../Components/CardHand.component";
import { CardSelectionResource } from "../Resources/CardSelection.resource";
import { CardsViewResource } from "../Resources/CardsView.resource";

/** Synchronise la main affichée et l'aperçu de pose avec l'état du jeu. */
export class CardsRenderSystem implements System {
  readonly name = "cards.render";
  readonly phase = SystemPhase.Render;
  readonly reads = [
    CardHandComponentType,
    CardSelectionResource,
    ControlsResource,
    GameBalanceResource,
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

    // La main affichée est celle du joueur actif : elle change avec lui, et
    // à chaque carte qu'il reçoit ou perd.
    const hand = selectedPlayerHand(world);
    const handChanged =
      view.renderedHand !== hand || view.renderedHandRevision !== hand.revision;
    if (handChanged) {
      view.cardSelector.setCards(hand.cards);
      view.renderedHand = hand;
      view.renderedHandRevision = hand.revision;
    }

    const balance = world.resources.get(GameBalanceResource);
    if (view.renderedBirthShapeRevision !== balance.birthShapeRevision) {
      // Les cartes « Birth pattern » changent de motif, de texte et de coût.
      view.cardSelector.refreshCards();
      view.renderedBirthShapeRevision = balance.birthShapeRevision;
    }

    if (handChanged || view.renderedSelectionRevision !== selection.revision) {
      view.cardSelector.syncSelectedCard(selection.getSelectedCardId());
      view.cardSelector.syncRotation(
        selection.getPlacementRotation(),
        selection.getSelectedPlaceable() !== null,
      );
      view.renderedSelectionRevision = selection.revision;
      layoutNeeded = true;
    }

    if (layoutNeeded) {
      layoutUiLayer(view.layer, screen);
      view.cardSelector.layoutWithinParent(screen);
      view.renderedScreenRevision = screen.revision;
    }

    view.preview.syncPreview(
      selection.getPreviewPlaceable(),
      world.resources.get(MapViewportResource).cellSize,
    );
  }
}
