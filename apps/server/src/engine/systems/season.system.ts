import { transitionAt } from "../season/season";
import type { MatchState } from "../types";

/** Aligne l'état de saison sur le cycle courant. */
export function seasonSystem(state: MatchState): void {
  const { cycle } = state.clock;
  if (state.season.transition.currentCycle === cycle) return;
  state.season.transition = transitionAt(state.rules.season, cycle);
}
