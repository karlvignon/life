import { CardHandComponentType } from "@/client/code/Cards/Components/CardHand.component";
import { CardCatalogResource } from "@/client/code/Cards/Resources/CardCatalog.resource";
import { CardFacts } from "@/client/code/Cards/Resources/CardFacts.resource";
import { CardSelectionResource } from "@/client/code/Cards/Resources/CardSelection.resource";
import { handCards } from "@/client/code/Cards/Utilities/HandCards";
import { advancePlayNotice } from "@/client/code/Cards/Utilities/PlayNotice";
import { transformToCardViewData } from "@/client/code/Cards/Utilities/presentCard";
import { selectedPlayerHand } from "@/client/code/Cards/Utilities/SelectedHand";
import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
} from "@/client/code/Core/Contracts/Player.contract";
import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { ControlsResource } from "@/client/code/Core/Runtime/ClientResources";
import { DeltaTimeResource } from "@/client/code/Core/Runtime/RuntimeResources";
import { GAME_COMMANDS } from "@/client/code/Core/Types/Controls.type";
import { CardsViewResource } from "../Resources/CardsView.resource";

/**
 * Publie la main du joueur actif et le sort de sa dernière carte, et dessine
 * dans la scène ce que la carte sélectionnée poserait.
 */
export class CardsRenderSystem implements System {
  readonly name = "cards.render";
  readonly phase = SystemPhase.Render;
  readonly reads = [
    CardHandComponentType,
    CardCatalogResource,
    CardSelectionResource,
    ControlsResource,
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

    // La main affichée est celle du joueur actif : elle change avec lui, et
    // à chaque carte qu'il reçoit ou perd.
    const hand = selectedPlayerHand(world);
    const handChanged =
      view.renderedHand !== hand || view.renderedHandRevision !== hand.revision;
    if (
      handChanged ||
      view.renderedSelectionRevision !== selection.revision ||
      view.renderedControlsRevision !== controls.revision
    ) {
      view.ui.hand.set({
        cards: handChanged
          ? handCards(world, hand).map(({ card, editable, own }) => ({
              data: transformToCardViewData(card),
              editable,
              own,
            }))
          : view.ui.hand.get().cards,
        selectedCardId: selection.getSelectedCardId(),
        rotation: selection.getPlacementRotation(),
        rotationShortcut: controls.getBinding(
          GAME_COMMANDS.rotatePlacementClockwise,
        ).label,
      });
      view.renderedHand = hand;
      view.renderedHandRevision = hand.revision;
      view.renderedSelectionRevision = selection.revision;
      view.renderedControlsRevision = controls.revision;
    }

    // Le fait ne vit qu'une frame : la vue garde le message et son délai.
    if (advancePlayNotice(world, view.playNotice)) {
      view.ui.notice.set(view.playNotice.notice);
    }

    view.preview.sync(selection.getPlacementPreview());
  }
}
