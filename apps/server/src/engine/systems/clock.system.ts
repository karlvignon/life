import { consumeDueSteps } from "../clock/clock";
import type { MatchState } from "../types";

/**
 * Fait avancer l'horloge. Au plus un cycle est produit par pas : chaque cycle
 * reçoit ainsi un pas de simulation complet. `cycleOpened` n'est vrai que
 * pendant ce pas-là.
 */
export function clockSystem(state: MatchState, dtMs: number): void {
  const { clock } = state;
  clock.cycleOpened = false;
  if (consumeDueSteps(clock, dtMs) === 0) return;
  if (clock.cycle >= Number.MAX_SAFE_INTEGER) {
    throw new RangeError("Game cycle exceeded Number.MAX_SAFE_INTEGER");
  }
  clock.cycle += 1;
  clock.cycleOpened = true;
}
