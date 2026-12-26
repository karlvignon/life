import { refreshCell } from "../attributes/effects";
import { reachesAdultSize } from "../plants/growth";
import type { MatchState } from "../types";

/**
 * Le cycle où une cellule devient adulte, ses modificateurs innés se mettent
 * à agir : le moteur d'attributs rétablit alors ses invariants.
 */
export function growthSystem(state: MatchState): void {
  if (!state.clock.cycleOpened) return;
  for (const cell of state.board.cells.values()) {
    // Une famille sans pousse est adulte dès sa naissance : rien à rétablir.
    if (reachesAdultSize(state, cell)) refreshCell(state, cell);
  }
}
