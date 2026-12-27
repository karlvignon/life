import {
  SPORE_GERMINATING_ORIGINS,
  sporeGerminationNeighborsOf,
} from "@/shared/content/spores";
import {
  createCell,
  gridOf,
  indexOf,
  insertCell,
  sporeAt,
  type CellState,
} from "../board/board";
import { comesOfAge } from "../plants/growth";
import { sporeCloneSeed } from "../plants/spores";
import type { MatchState } from "../types";

/**
 * Fait germer les spores : une cellule qui devient adulte fait pousser sa
 * pareille sur chaque spore de son équipe posé à côté d'elle, et le consomme.
 * Le spore d'une autre équipe ne bouge pas.
 *
 * Seule une cellule dont l'origine est admise (`SPORE_GERMINATING_ORIGINS`)
 * fait germer : par défaut celle qu'un joueur a posée d'une carte. La plante
 * qui pousse sur un spore a le spore pour origine ; elle ne fait donc rien
 * germer à son tour, sauf si cette origine est admise. Dans ce cas une ligne
 * de spores se remonte d'une plante à la suivante, au rythme de leur pousse,
 * ou dans le pas même pour une famille adulte dès sa naissance.
 *
 * Tourne à chaque pas, avant la règle de mort :
 *
 * - une cellule sans pousse peut naître à n'importe quel pas (une carte), et
 *   n'est `newborn` que jusqu'à la règle de mort ;
 * - une cellule condamnée par ce cycle ne fait rien germer ;
 * - un spore déposé par une mort de ce pas n'agit qu'au suivant.
 */
export function sporeSystem(state: MatchState): void {
  const { board, plants } = state;
  if (board.spores.size === 0) return;

  // Dans l'ordre du plateau : deux plantes qui se disputent un spore sont
  // départagées par leur ordre de naissance.
  const matured: CellState[] = [];
  const grid = gridOf(board);
  const { cycleOpened } = state.clock;
  for (const cell of board.cells.values()) {
    // Hors d'un cycle, seule une cellule qui vient de naître peut devenir
    // adulte : les autres ne sont pas regardées.
    if (!cycleOpened && !cell.newborn) continue;
    if (plants.condemned.has(indexOf(board, cell.x, cell.y))) continue;
    if (germinates(state, cell)) matured.push(cell);
  }

  // La file s'allonge des clones nés adultes, si leur origine est admise ;
  // chaque germination consomme un spore, elle se vide donc toujours.
  for (let cursor = 0; cursor < matured.length; cursor++) {
    const parent = matured[cursor]!;
    for (const offset of sporeGerminationNeighborsOf(grid.kind)) {
      const { x, y } = grid.translate(parent, offset);
      if (sporeAt(board, x, y)?.teamId !== parent.teamId) continue;
      const clone = createCell(
        board,
        sporeCloneSeed(state, parent, x, y),
        state.clock.cycle,
      );
      // La cellule prend la case : le spore disparaît avec la pose.
      insertCell(board, clone);
      if (germinates(state, clone)) matured.push(clone);
    }
  }
}

/** Vrai si cette cellule fait germer, à ce pas, les spores posés à côté d'elle. */
function germinates(state: MatchState, cell: Readonly<CellState>): boolean {
  return (
    SPORE_GERMINATING_ORIGINS.includes(cell.origin) && comesOfAge(state, cell)
  );
}
