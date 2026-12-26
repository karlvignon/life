import { expireModifiers } from "../attributes/effects";
import type { MatchState } from "../types";

/**
 * Retire, au début du cycle, les modificateurs de case et de cellule échus.
 * Une durée se compte en cycles : rien ne peut échoir entre deux cycles.
 */
export function modifierExpirationSystem(state: MatchState): void {
  if (!state.clock.cycleOpened) return;
  expireModifiers(state);
}
