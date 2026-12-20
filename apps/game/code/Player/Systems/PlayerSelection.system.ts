import {
  PlayerIndexResource,
  SelectedPlayerResource,
} from "../../Core/Contracts/Player.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  uiEvents,
  UiEventsResource,
} from "../../Core/Runtime/RuntimeResources";
import type { PlayerEventMap } from "../Types/PlayerUi.type";

/** Applique les demandes de changement de joueur actif. */
export class PlayerSelectionSystem implements System {
  readonly name = "player.selection";
  readonly phase = SystemPhase.Input;
  readonly reads = [UiEventsResource, PlayerIndexResource] as const;
  readonly writes = [SelectedPlayerResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const requests = uiEvents<PlayerEventMap>(world).read("player:select");
    if (requests.length === 0) return;
    const index = world.resources.get(PlayerIndexResource);
    const selected = world.resources.get(SelectedPlayerResource);
    for (const { playerId } of requests) {
      const entity = index.get(playerId);
      if (entity !== undefined) selected.entity = entity;
    }
  }
}
