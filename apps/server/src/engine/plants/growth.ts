import {
  behaviorsActive,
  cellGrowth,
  type CellGrowth,
} from "../../content/growth";
import type { CellState } from "../board/board";
import { matchContent } from "../content";
import type { MatchState } from "../types";

/** État de pousse de la cellule au cycle courant. */
export function growthOf(
  state: MatchState,
  cell: Readonly<CellState>,
): CellGrowth {
  const { essences, balance } = matchContent(state);
  return cellGrowth(
    cell.bornAtCycle,
    state.clock.cycle,
    balance.getGrowthCycles(essences.get(cell.essenceId).familyId),
  );
}

/**
 * Vrai quand les comportements de la cellule agissent (effets de naissance,
 * de cycle et de mort, modificateurs innés) : jamais tant qu'elle pousse.
 */
export function isAdult(state: MatchState, cell: Readonly<CellState>): boolean {
  return behaviorsActive(growthOf(state, cell));
}
