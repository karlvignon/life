import {
  BLIND_SEEDING_BEHAVIOR_ID,
  type BehaviorInstance,
} from "@/shared/content/behaviors";
import type { CellIndex } from "@/shared/content/grid";
import type { TeamId } from "@/shared/content/teams";
import { currentAttribute } from "../attributes/current";
import { indexOf } from "../board/board";
import type { MatchState } from "../types";

/**
 * Cases dans lesquelles une équipe peut semer : carré de rayon `seedRange`
 * autour de chacune de ses cellules qui en porte un.
 *
 * Seule la valeur courante de l'attribut compte : une cellule de portée nulle
 * ne sème pas, quels que soient les modificateurs qui y mènent. Tant qu'elle
 * pousse, ses modificateurs innés sont sans effet : elle n'ouvre aucune
 * portée.
 */
export function seedCoverage(
  state: MatchState,
  teamId: TeamId,
): Set<CellIndex> {
  const { board } = state;
  const covered = new Set<CellIndex>();
  for (const cell of board.cells.values()) {
    if (cell.teamId !== teamId) continue;
    const range = Math.floor(currentAttribute(state, cell, "seedRange"));
    if (range < 1) continue;

    const minX = Math.max(0, cell.x - range);
    const maxX = Math.min(board.width - 1, cell.x + range);
    const minY = Math.max(0, cell.y - range);
    const maxY = Math.min(board.height - 1, cell.y + range);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) covered.add(indexOf(board, x, y));
    }
  }
  return covered;
}

/**
 * Semis à l'aveugle : une carte qui porte ce comportement se pose sans
 * alliée à portée.
 */
export function hasBlindSeeding(
  behaviors: ReadonlyArray<Readonly<BehaviorInstance>>,
): boolean {
  return behaviors.some(
    ({ behaviorId }) => behaviorId === BLIND_SEEDING_BEHAVIOR_ID,
  );
}
