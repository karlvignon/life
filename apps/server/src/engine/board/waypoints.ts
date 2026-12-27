import type { CellIndex } from "@/shared/content/map/grid";
import type { PlayerId } from "@/shared/content/players";
import type { BoardState, WaypointState } from "./board";

/**
 * Waypoints : la case que chaque joueur désigne comme cible. Un joueur en a
 * un au plus ; il le pose où il veut sur la carte, le déplace et le retire
 * librement. La carte les connaît tous, chaque joueur ne voit que le sien.
 */

/** Le waypoint du joueur, s'il en a posé un. */
export function waypointOf(
  board: BoardState,
  playerId: PlayerId,
): Readonly<WaypointState> | undefined {
  return board.waypoints.get(playerId);
}

/**
 * Pose le waypoint du joueur sur la case, ou l'y déplace. Le poser où il est
 * déjà ne change rien : ce qui le suit ne repart pas de zéro.
 */
export function placeWaypoint(
  board: BoardState,
  playerId: PlayerId,
  index: CellIndex,
): void {
  if (board.waypoints.get(playerId)?.index === index) return;
  board.waypointRevision += 1;
  board.waypoints.set(playerId, { index, revision: board.waypointRevision });
}

/** Retire le waypoint du joueur ; faux s'il n'en avait pas. */
export function removeWaypoint(board: BoardState, playerId: PlayerId): boolean {
  return board.waypoints.delete(playerId);
}
