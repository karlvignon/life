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
import { MapUiEvents } from "../Resources/MapEvents.resource";
import { MapPickingResource } from "../Resources/MapPicking.resource";
import { MapViewportResource } from "../Resources/MapViewport.resource";
import { WaypointsResource } from "../Resources/Waypoints.resource";
import { MAP_SYSTEMS } from "../SystemNames";

/**
 * Traduit un clic sur la carte en demande de waypoint : le poser sur la case
 * cliquée, ou le retirer si c'est déjà là qu'il est. Rien n'est posé ici :
 * le serveur décide (`engine/commands/setWaypoint.ts`), et le waypoint
 * revient par la réplication.
 */
export class WaypointInputSystem implements System {
  readonly name = MAP_SYSTEMS.waypointInput;
  readonly phase = SystemPhase.Input;
  readonly after = [MAP_SYSTEMS.gridLayout] as const;
  readonly reads = [
    InputStateResource,
    ControlsResource,
    MapPickingResource,
    // Ce que lit la visée d'une carte à plat.
    MapViewportResource,
    CellGridResource,
    WaypointsResource,
    SelectedPlayerResource,
    PlayerIdentityComponentType,
    TeamMembershipComponentType,
  ] as const;
  readonly writes = [MapUiEvents.resource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const input = world.resources.get(InputStateResource);
    if (input.pointerPresses.length === 0) return;
    const placeButton = world.resources
      .get(ControlsResource)
      .getBinding(GAME_COMMANDS.placeWaypoint).button;

    for (const press of input.pointerPresses) {
      if (press.button !== placeButton || press.overUi) continue;
      const position = world.resources
        .get(MapPickingResource)
        .cellAt(press.x, press.y);
      if (!position) continue;
      const { playerId } = selectedPlayer(world);
      const current = world.resources
        .get(WaypointsResource)
        .byPlayer.get(playerId);
      const onWaypoint = current?.x === position.x && current.y === position.y;
      MapUiEvents.of(world).emit("map:set-waypoint", {
        playerId,
        position: onWaypoint ? null : position,
      });
    }
  }
}
