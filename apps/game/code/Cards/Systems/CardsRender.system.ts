import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { layoutUiLayer } from "../../Core/view";
import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
} from "@/client/code/Core/Contracts/Player.contract";
import {
  ControlsResource,
  ScreenSizeResource,
} from "@/client/code/Core/Runtime/ClientResources";
import { DeltaTimeResource } from "@/client/code/Core/Runtime/RuntimeResources";
import { GAME_COMMANDS } from "@/client/code/Core/Types/Controls.type";
import { MapViewportResource } from "@/client/code/Map/main";
import { CardHandComponentType } from "@/client/code/Cards/Components/CardHand.component";
import { CardCatalogResource } from "@/client/code/Cards/Resources/CardCatalog.resource";
import { CardFacts } from "@/client/code/Cards/Resources/CardFacts.resource";
import { CardSelectionResource } from "@/client/code/Cards/Resources/CardSelection.resource";
import { CardsViewResource } from "../Rendering/CardsView.resource";
import { handCards } from "@/client/code/Cards/Utilities/HandCards";
import { advancePlayNotice } from "@/client/code/Cards/Utilities/PlayNotice";
import { selectedPlayerHand } from "@/client/code/Cards/Utilities/SelectedHand";

/** Synchronise la main affichée et l'aperçu de pose avec l'état du jeu. */
export class CardsRenderSystem implements System {
  readonly name = "cards.render";
  readonly phase = SystemPhase.Render;
  readonly reads = [
    CardHandComponentType,
    CardCatalogResource,
    CardSelectionResource,
    ControlsResource,
    ScreenSizeResource,
    MapViewportResource,
    CardFacts.resource,
    DeltaTimeResource,
    SelectedPlayerResource,
    PlayerIdentityComponentType,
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
      view.cardSelector.setCards(handCards(world, hand));
      view.renderedHand = hand;
      view.renderedHandRevision = hand.revision;
    }

    if (handChanged || view.renderedSelectionRevision !== selection.revision) {
      view.cardSelector.syncSelectedCard(selection.getSelectedCardId());
      view.cardSelector.syncRotation(
        selection.getPlacementRotation(),
        selection.getSelectedCardId() !== null,
      );
      view.renderedSelectionRevision = selection.revision;
      layoutNeeded = true;
    }

    if (layoutNeeded) {
      layoutUiLayer(view.layer, screen);
      view.cardSelector.layoutWithinParent(screen);
      view.renderedScreenRevision = screen.revision;
    }

    // Le fait ne vit qu'une frame : la vue garde le message et son délai.
    if (advancePlayNotice(world, view.playNotice)) {
      const notice = view.playNotice.notice;
      view.cardSelector.syncPlayNotice(
        notice?.text ?? null,
        notice?.success ?? false,
      );
    }

    view.preview.syncPreview(
      selection.getPlacementPreview(),
      world.resources.get(MapViewportResource).display,
    );
  }
}
