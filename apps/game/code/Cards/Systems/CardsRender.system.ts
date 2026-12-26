import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import { layoutUiLayer } from "../../Core/view";
import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
} from "../../Core/Contracts/Player.contract";
import {
  ControlsResource,
  ScreenSizeResource,
} from "../../Core/Runtime/ClientResources";
import { DeltaTimeResource } from "../../Core/Runtime/RuntimeResources";
import { GAME_COMMANDS } from "../../Core/Types/Controls.type";
import { MapViewportResource } from "../../Map/main";
import { CardHandComponentType } from "../Components/CardHand.component";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import { CardFacts } from "../Resources/CardFacts.resource";
import { CardSelectionResource } from "../Resources/CardSelection.resource";
import {
  type CardsView,
  CardsViewResource,
} from "../Rendering/CardsView.resource";
import {
  describePlayRejection,
  PLAY_NOTICE_DURATION_MS,
} from "../Rendering/presentPlayRejection";
import { describeCardSave } from "../Rendering/presentCardSave";
import { isOwnCard } from "../Utilities/CardHand";
import { selectedPlayerHand } from "../Utilities/SelectedHand";
import { cardDraftCells } from "@/server/src/content/cards/CustomCard";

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
      const catalog = world.resources.get(CardCatalogResource);
      view.cardSelector.setCards(
        hand.cardIds.flatMap((cardId) => {
          const card = catalog.getCard(cardId);
          if (!card) return [];
          return {
            card,
            editable: cardDraftCells(card) !== null,
            own: isOwnCard(hand, cardId),
          };
        }),
      );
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

    this.syncPlayNotice(world, view);

    view.preview.syncPreview(
      selection.getPlacementPreview(),
      world.resources.get(MapViewportResource).cellSize,
    );
  }

  /**
   * Un refus adressé au joueur local (pose, création, retrait) et le sort
   * d'une carte qu'il a demandé de sauvegarder s'affichent quelques
   * secondes ; une pose réussie les efface. Le fait ne vit qu'une frame : la
   * vue garde le message.
   */
  private syncPlayNotice(world: World, view: CardsView): void {
    const facts = CardFacts.of(world);
    const { playerId } = world.requireComponent(
      world.resources.get(SelectedPlayerResource).entity,
      PlayerIdentityComponentType,
    );
    const isLocal = (fact: { playerId: string }) => fact.playerId === playerId;
    const refusal = [
      ...facts.read("card:play-rejected"),
      ...facts.read("card:create-rejected"),
      ...facts.read("card:discard-rejected"),
    ]
      .filter(isLocal)
      .at(-1);
    if (refusal) {
      view.playNoticeRemainingMs = PLAY_NOTICE_DURATION_MS;
      view.cardSelector.syncPlayNotice(describePlayRejection(refusal.reason));
      return;
    }
    const saved = facts.read("card:saved").filter(isLocal).at(-1);
    if (saved) {
      const { text, success } = describeCardSave(saved.result);
      view.playNoticeRemainingMs = PLAY_NOTICE_DURATION_MS;
      view.cardSelector.syncPlayNotice(text, success);
      return;
    }
    if (view.playNoticeRemainingMs <= 0) return;
    view.playNoticeRemainingMs = facts.read("card:played").some(isLocal)
      ? 0
      : view.playNoticeRemainingMs -
        world.resources.get(DeltaTimeResource).milliseconds;
    if (view.playNoticeRemainingMs <= 0) {
      view.playNoticeRemainingMs = 0;
      view.cardSelector.syncPlayNotice(null);
    }
  }
}
