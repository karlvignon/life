import type { ErrorCode } from "@/shared/contracts/errors";
import type { CellIndex } from "@/shared/content/map/grid";
import { indexOf, isInside, type BoardState } from "./board";

/** Case visée par une pose. */
export interface PlacementTarget {
  readonly x: number;
  readonly y: number;
}

/**
 * Règle géométrique d'une pose : chaque case est dans la grille et visée une
 * seule fois, et l'une au moins est vide. Une case déjà vivante n'est jamais
 * recouverte, quelle que soit son essence : la pose la saute (`freeTargets`).
 * Renvoie le premier refus dans l'ordre des cases, ou null.
 */
export function placementIssue(
  board: BoardState,
  targets: ReadonlyArray<PlacementTarget>,
): ErrorCode | null {
  if (targets.length === 0) return "PLACEMENT_EMPTY";
  const visited = new Set<CellIndex>();
  let free = 0;
  for (const { x, y } of targets) {
    if (!isInside(board, x, y)) return "CELL_OUT_OF_BOUNDS";
    const index = indexOf(board, x, y);
    if (visited.has(index)) return "CELL_DUPLICATED";
    visited.add(index);
    if (!board.cells.has(index)) free++;
  }
  return free === 0 ? "CELL_OCCUPIED" : null;
}

/**
 * Ce qu'une pose met vraiment sur la carte : ses cases vides, dans l'ordre.
 * Celles qui portent déjà une cellule vivante restent comme elles sont.
 */
export function freeTargets<T extends PlacementTarget>(
  board: BoardState,
  targets: ReadonlyArray<T>,
): T[] {
  return targets.filter(({ x, y }) => !board.cells.has(indexOf(board, x, y)));
}
