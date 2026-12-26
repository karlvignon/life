import type { ErrorCode } from "../../contracts/errors";
import type { EssenceId } from "../../content/essences";
import type { CellIndex } from "../../content/grid";
import { indexOf, isInside, type BoardState } from "./board";

/** Case visée par une pose, avec l'essence de la cellule à y mettre. */
export interface PlacementTarget {
  readonly x: number;
  readonly y: number;
  readonly essenceId: EssenceId;
}

/**
 * Règle géométrique d'une pose : chaque case est dans la grille, visée une
 * seule fois, et vide ou déjà occupée par l'essence qu'on y pose. Renvoie le
 * premier refus dans l'ordre des cases, ou null.
 */
export function placementIssue(
  board: BoardState,
  targets: ReadonlyArray<PlacementTarget>,
): ErrorCode | null {
  if (targets.length === 0) return "PLACEMENT_EMPTY";
  const visited = new Set<CellIndex>();
  for (const { x, y, essenceId } of targets) {
    if (!isInside(board, x, y)) return "CELL_OUT_OF_BOUNDS";
    const index = indexOf(board, x, y);
    if (visited.has(index)) return "CELL_DUPLICATED";
    visited.add(index);
    const occupant = board.cells.get(index);
    if (occupant && occupant.essenceId !== essenceId) return "ESSENCE_CONFLICT";
  }
  return null;
}
