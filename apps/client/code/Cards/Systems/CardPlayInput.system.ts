import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import {
  PlayerIdentityComponentType,
  selectedPlayer,
  SelectedPlayerResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  ControlsResource,
  InputStateResource,
} from "../../Core/Runtime/ClientResources";
import { GAME_COMMANDS } from "../../Core/Types/Controls.type";
import { MapPickingResource, MapViewportResource } from "../../Map/main";
import { CardCommandQueueResource } from "../Resources/CardCommandQueue.resource";
import { CardSelectionResource } from "../Resources/CardSelection.resource";
import { CARDS_SYSTEMS } from "../SystemNames";

/**
 * Traduit un clic sur la carte en commande `play-card` : qui joue, quelle
 * carte, où, dans quel sens. Ne vérifie ni la main ni le coût : c'est le
 * travail du serveur (`engine/commands/playCard.ts`).
 */
export class CardPlayInputSystem implements System {
  readonly name = CARDS_SYSTEMS.playInput;
  readonly phase = SystemPhase.Input;
  readonly after = [CARDS_SYSTEMS.selectionInput] as const;
  readonly reads = [
    InputStateResource,
    ControlsResource,
    CardSelectionResource,
    MapPickingResource,
    // Ce que lit la visée d'une carte à plat.
    MapViewportResource,
    CellGridResource,
    SelectedPlayerResource,
    PlayerIdentityComponentType,
    TeamMembershipComponentType,
  ] as const;
  readonly writes = [CardCommandQueueResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const selection = world.resources.get(CardSelectionResource);
    const cardId = selection.getSelectedCardId();
    if (cardId === null) return;
    const input = world.resources.get(InputStateResource);
    const placeButton = world.resources
      .get(ControlsResource)
      .getBinding(GAME_COMMANDS.placeSelectedCard).button;

    for (const press of input.pointerPresses) {
      if (press.button !== placeButton || press.overUi) continue;
      // La case visée est celle du clic, pas celle du dernier survol.
      const origin = world.resources
        .get(MapPickingResource)
        .cellAt(press.x, press.y);
      if (!origin) continue;
      world.resources.get(CardCommandQueueResource).enqueue({
        kind: "play-card",
        playerId: selectedPlayer(world).playerId,
        cardId,
        origin,
        rotation: selection.getPlacementRotation(),
      });
    }
  }
}
