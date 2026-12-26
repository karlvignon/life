import {
  behaviorsActive,
  cellGrowth,
  type CellGrowth,
} from "@/shared/content/growth";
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

/**
 * Vrai le pas où une cellule qui pousse atteint sa taille adulte : celui qui
 * ouvre le cycle où son âge égale la durée de pousse de sa famille. Jamais
 * pour une famille sans pousse, adulte dès sa naissance.
 */
export function reachesAdultSize(
  state: MatchState,
  cell: Readonly<CellState>,
): boolean {
  if (!state.clock.cycleOpened) return false;
  const { age, growthCycles } = growthOf(state, cell);
  return age >= 1 && age === growthCycles;
}

/**
 * Vrai le pas où la cellule devient adulte, une seule fois dans sa vie :
 *
 * - elle pousse : le pas où elle atteint sa taille adulte ;
 * - sa famille ne pousse pas : le pas de sa naissance, tant qu'elle est
 *   `newborn`. La règle de mort remet ce drapeau à faux : ce prédicat se lit
 *   donc avant `lifecycleSystem`.
 */
export function comesOfAge(
  state: MatchState,
  cell: Readonly<CellState>,
): boolean {
  return growthOf(state, cell).growthCycles === 0
    ? cell.newborn
    : reachesAdultSize(state, cell);
}
