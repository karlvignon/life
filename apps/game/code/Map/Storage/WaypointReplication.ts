import type { World } from "../../Core/ECS/World";
import { WaypointsResource } from "../Resources/Waypoints.resource";
import type { WaypointReplica } from "../Types/Waypoint.type";

/**
 * Réplication des waypoints : le client retient ceux que le serveur lui
 * donne, tels quels. Un joueur absent de la liste n'est pas touché : son
 * waypoint ne regarde pas ce client.
 */
export function applyWaypoints(
  world: World,
  waypoints: ReadonlyArray<WaypointReplica>,
): void {
  const store = world.resources.get(WaypointsResource);
  let changed = false;
  for (const { playerId, position } of waypoints) {
    const known = store.byPlayer.get(playerId);
    if (position === null) {
      if (store.byPlayer.delete(playerId)) changed = true;
    } else if (known?.x !== position.x || known.y !== position.y) {
      store.byPlayer.set(playerId, Object.freeze({ ...position }));
      changed = true;
    }
  }
  if (changed) store.revision++;
}
