import { clampSpeed } from "../clock/clock";
import type { Command, CommandResult, MatchState } from "../types";

type SetSpeedCommand = Extract<Command, { type: "setSpeed" }>;

/**
 * Change la vitesse de la simulation, ramenée dans les bornes de la partie ;
 * 0 la met en pause. Elle vaut à partir du pas suivant.
 */
export function setSpeed(
  state: MatchState,
  cmd: SetSpeedCommand,
): CommandResult {
  if (!state.players.has(cmd.playerId)) {
    return { ok: false, code: "PLAYER_NOT_FOUND" };
  }

  state.clock.stepsPerSecond = clampSpeed(
    state.rules.speed,
    cmd.stepsPerSecond,
  );
  return { ok: true };
}
