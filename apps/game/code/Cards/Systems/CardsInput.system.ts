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
import type { Placeable } from "../Model/Placeable";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import { CardSelectionResource } from "../Resources/CardSelection.resource";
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
    HoveredGridCellResource,
    MapViewportResource,
    GridResource,
  ] as const;
  readonly writes = [
    CardSelectionResource,
    MapCommandQueueResource,
    GameBalanceResource,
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
    for (const { cardId } of events.read("card:select")) {
      const card = catalog.getCard(cardId);
      if (card) selection.toggleSelectedCard(card);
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
      const staminaCost = selection.getSelectedCardStaminaCost();
      if (!placement || staminaCost === null) continue;
      queue.enqueue(createPlacementCommand(world, placement, staminaCost));
    }
  }
}

function createPlacementCommand(
  world: World,
  placement: Placeable,
  staminaCost: number,
) {
  const player = selectedPlayer(world);
  const essence = placement.getEssence();
  const free =
    world.resources.get(DevSettingsResource).cardStaminaCostsDisabled;
  return {
    kind: "place-cells",
    rules: "seeding",
    staminaCost: free ? 0 : staminaCost,
    cells: placement.getWorldCells(),
    template: {
      essenceId: essence.id,
      life: essence.initialState.life,
      maximumLife: essence.initialState.maximumLife,
      reproductionPoints: essence.initialState.reproductionPoints,
      playerId: player.playerId,
      teamId: player.teamId,
      rotationDegrees: placement.getRotation(),
      behaviors: placement.getBehaviors(),
    },
  } as const;
}
