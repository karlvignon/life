import { recoverStamina } from "../player/stamina";
import type { MatchState } from "../types";

/**
 * Rend de la stamina à chaque joueur, une fois par cycle : rien en pause, et
 * d'autant plus vite que la simulation accélère.
 */
export function staminaSystem(state: MatchState): void {
  if (!state.clock.cycleOpened) return;
  for (const player of state.players.values()) {
    recoverStamina(player, state.rules.staminaRecoveryPerCycle);
  }
}
