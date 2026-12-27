import {
  PlayerIdentityComponentType,
  selectedPlayer,
  SelectedPlayerResource,
  TeamCatalogResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  WaypointExtractionResource,
  WaypointsResource,
} from "../Resources/Waypoints.resource";
import { MAP_SYSTEMS } from "../SystemNames";

/** Couleur du waypoint d'un joueur dont l'équipe n'a pas de couleur connue. */
export const DEFAULT_WAYPOINT_COLOR = 0xe2e8f0;

/**
 * Extrait le waypoint à dessiner : celui du joueur qui tient la souris, à la
 * couleur de son équipe. Ceux des autres ne sont jamais montrés.
 */
export class WaypointExtractionSystem implements System {
  readonly name = MAP_SYSTEMS.waypointExtraction;
  readonly phase = SystemPhase.RenderExtraction;
  readonly reads = [
    WaypointsResource,
    SelectedPlayerResource,
    TeamCatalogResource,
    PlayerIdentityComponentType,
    TeamMembershipComponentType,
  ] as const;
  readonly writes = [WaypointExtractionResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const store = world.resources.get(WaypointsResource);
    const extraction = world.resources.get(WaypointExtractionResource);
    const { playerId, teamId } = selectedPlayer(world);
    const sourceKey = `${store.revision}:${playerId}`;
    if (sourceKey === extraction.sourceKey) return;

    extraction.sourceKey = sourceKey;
    const position = store.byPlayer.get(playerId);
    extraction.marker = position
      ? {
          x: position.x,
          y: position.y,
          color:
            world.resources.tryGet(TeamCatalogResource)?.get(teamId)?.color ??
            DEFAULT_WAYPOINT_COLOR,
        }
      : null;
    extraction.revision++;
  }
}
