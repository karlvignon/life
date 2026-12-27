import { indexOf, isInside } from "../board/board";
import { placeWaypoint, removeWaypoint } from "../board/waypoints";
import type { Command, CommandResult, MatchState } from "../types";

type SetWaypointCommand = Extract<Command, { type: "setWaypoint" }>;

/**
 * Pose le waypoint du joueur sur une case de la carte, l'y déplace, ou le
 * retire (`position: null`). Rien ne s'y oppose : la case peut être occupée,
 * hors de portée de semis, à n'importe quel moment de la partie.
 */
export function setWaypoint(
  state: MatchState,
  cmd: SetWaypointCommand,
): CommandResult {
  if (!state.players.has(cmd.playerId)) {
    return { ok: false, code: "PLAYER_NOT_FOUND" };
  }
  const { board } = state;
  if (cmd.position === null) {
    removeWaypoint(board, cmd.playerId);
    return { ok: true };
  }
  const { x, y } = cmd.position;
  if (!isInside(board, x, y)) {
    return { ok: false, code: "CELL_OUT_OF_BOUNDS" };
  }
  placeWaypoint(board, cmd.playerId, indexOf(board, x, y));
  return { ok: true };
}
