import { selectedPlayer } from "../../Core/Contracts/Player.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import {
  ControlsResource,
  DevSettingsResource,
  GameBalanceResource,
  InputStateResource,
  uiEvents,
  UiEventsResource,
} from "../../Core/Runtime/RuntimeResources";
import { GAME_COMMANDS } from "../../Core/Types/Controls.type";
import {
  GridResource,
  HoveredGridCellResource,
  MapCommandQueueResource,
  MapViewportResource,
  screenToGrid,
} from "../../Map/main";
import type { EssenceDefinition } from "../../Plants/main";
import {
  CardHandComponentType,
  selectedPlayerHand,
} from "../Components/CardHand.component";
import type { Placeable } from "../Model/Placeable";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import { CardSelectionResource } from "../Resources/CardSelection.resource";
import { PendingCardPlaysResource } from "../Resources/PendingCardPlays.resource";
import type { CellCreatorEventMap } from "../Types/CardUi.type";

/**
 * Traduit les intentions du joueur (sélecteurs, raccourci de rotation, clic
 * sur la carte) en état de sélection et en commandes Map. Ne modifie jamais
 * la carte directement.
 */
export class CardsInputSystem implements System {
  readonly name = "cards.input";
  readonly phase = SystemPhase.Input;
  readonly after = ["map.hover-input"] as const;
  readonly reads = [
    UiEventsResource,
    InputStateResource,
    ControlsResource,
    DevSettingsResource,
    CardCatalogResource,
    CardHandComponentType,
    HoveredGridCellResource,
    MapViewportResource,
    GridResource,
  ] as const;
  readonly writes = [
    CardSelectionResource,
    MapCommandQueueResource,
    GameBalanceResource,
    PendingCardPlaysResource,
  ] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const events = uiEvents<CellCreatorEventMap>(world);
    const catalog = world.resources.get(CardCatalogResource);
    const selection = world.resources.get(CardSelectionResource);
    const controls = world.resources.get(ControlsResource);
    const input = world.resources.get(InputStateResource);
    const queue = world.resources.get(MapCommandQueueResource);

    for (const { essenceId } of events.read("essence:select")) {
      const family = catalog.getFamily(essenceId);
      if (family) selection.setSelectedFamily(family);
    }
    for (const { familyId, shapeId } of events.read("birth-shape:select")) {
      const balance = world.resources.get(GameBalanceResource);
      if (balance.getBirthShape(familyId) !== undefined) {
        balance.setBirthShape(familyId, shapeId);
      }
    }
    // Seules les cartes en main du joueur actif se jouent. La famille
    // sélectionnée suit la carte choisie.
    const hand = selectedPlayerHand(world);
    for (const { cardId } of events.read("card:select")) {
      const card = hand.get(cardId);
      const family = card && catalog.getFamily(card.familyId);
      if (!card || !family) continue;
      selection.setSelectedFamily(family);
      selection.toggleSelectedCard(card);
    }
    // Une carte retirée de la main, ou restée chez un autre joueur, ne peut
    // plus être posée.
    const selectedCardId = selection.getSelectedCardId();
    if (selectedCardId !== null && !hand.has(selectedCardId)) {
      selection.clearSelectedCard();
    }

    const rotations =
      events.read(GAME_COMMANDS.rotatePlacementClockwise).length +
      controls.countPresses(GAME_COMMANDS.rotatePlacementClockwise, input);
    for (let turn = 0; turn < rotations; turn++) {
      selection.rotatePlacementClockwise();
    }

    if (events.read("map:clear").length > 0) {
      queue.enqueue({ kind: "clear-map" });
      selection.clearSelectedCard();
    }

    selection.setPreviewOrigin(
      world.resources.get(HoveredGridCellResource).position,
    );

    const placeButton = controls.getBinding(
      GAME_COMMANDS.placeSelectedCard,
    ).button;
    for (const press of input.pointerPresses) {
      if (press.button !== placeButton || press.overUi) continue;
      selection.setPreviewOrigin(
        screenToGrid(
          world.resources.get(MapViewportResource),
          world.resources.get(GridResource),
          press.x,
          press.y,
        ),
      );
      const placement = selection.getPreviewPlaceable();
      const playedCardId = selection.getSelectedCardId();
      const card = playedCardId === null ? undefined : hand.get(playedCardId);
      if (!placement || !card) continue;
      const pendingPlays = world.resources.get(PendingCardPlaysResource);
      // Une carte à usage unique ne se pose qu'une fois, même sur deux clics
      // de la même frame.
      if (pendingPlays.some((play) => play.cardId === card.id)) continue;
      const commandId = queue.enqueue(
        createPlacementCommand(world, placement, card.staminaCost),
      );
      if (card.consumable) {
        pendingPlays.push({ commandId, cardId: card.id, hand });
      }
    }
  }
}

function createPlacementCommand(
  world: World,
  placement: Placeable,
  staminaCost: number,
) {
  const player = selectedPlayer(world);
  const cells = placement.getWorldCells();
  // Le gabarit porte l'essence de la première case et les comportements de
  // la carte ; une case d'une autre essence, ou avec ses propres
  // comportements, les précise pour elle seule.
  const template = cells[0]!.essence;
  const free =
    world.resources.get(DevSettingsResource).cardStaminaCostsDisabled;
  return {
    kind: "place-cells",
    rules: "seeding",
    staminaCost: free ? 0 : staminaCost,
    cells: cells.map(({ x, y, essence, behaviors }) => ({
      x,
      y,
      ...(essence.id !== template.id && cellState(essence)),
      ...(behaviors.length > 0 && { behaviors }),
    })),
    template: {
      ...cellState(template),
      playerId: player.playerId,
      teamId: player.teamId,
      rotationDegrees: placement.getRotation(),
      behaviors: placement.getBehaviors(),
    },
  } as const;
}

function cellState(essence: Readonly<EssenceDefinition>) {
  return {
    essenceId: essence.id,
    life: essence.initialState.life,
    maximumLife: essence.initialState.maximumLife,
    reproductionPoints: essence.initialState.reproductionPoints,
  };
}
