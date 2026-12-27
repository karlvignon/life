import type { LobbyStatus } from "@/shared/content/lobby";
import { LOBBY_CONFIG_KEYS } from "@/shared/content/lobbyConfig";
import { SeatSchema, type MatchSchema } from "@/shared/schema/MatchSchema";

/**
 * Recopie ce qu'une room publie d'elle-même (phase, configuration, places)
 * dans ce que Colyseus synchronise. Avec `syncMatch`, c'est le seul endroit
 * qui écrit le Schema (R2).
 */
export function syncLobby(status: LobbyStatus, target: MatchSchema): void {
  target.phase = status.phase;
  for (const key of LOBBY_CONFIG_KEYS) {
    target.config.set(key, status.config[key]);
  }
  status.seats.forEach((seat, index) => {
    let view = target.seats[index];
    if (!view) {
      view = new SeatSchema();
      target.seats.push(view);
    }
    view.playerId = seat.playerId;
    view.label = seat.label;
    view.teamId = seat.teamId;
    view.teamLabel = seat.teamLabel;
    view.teamColor = seat.teamColor;
    view.occupied = seat.occupied;
    view.connected = seat.connected;
    view.host = seat.host;
  });
}
