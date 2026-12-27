import type {
  BehaviorInstance,
  CaptureCondition,
} from "@/shared/content/behaviors";
import type { CellIndex } from "@/shared/content/map/grid";
import { NEUTRAL_PLAYER_ID, type PlayerId } from "@/shared/content/players";
import {
  gridOf,
  indexOf,
  type BoardState,
  type CellState,
} from "../board/board";

/**
 * Joueur qui encercle la case, qu'elle porte une cellule ou non : toutes ses
 * voisines existent, sont vivantes et sont toutes à lui. `null` sinon : une
 * voisine vide, à personne ou à un autre joueur, ou une case au bord de la
 * grille, que rien n'encercle.
 */
export function surroundingPlayerAt(
  board: BoardState,
  target: CellIndex,
): PlayerId | null {
  let neighbors = 0;
  let playerId: PlayerId | null = null;
  let broken = false;
  const grid = gridOf(board);
  grid.forEachNeighborIndex(target, (index) => {
    neighbors += 1;
    const neighbor = board.cells.get(index);
    if (!neighbor || neighbor.playerId === NEUTRAL_PLAYER_ID) {
      broken = true;
    } else if (playerId === null) {
      playerId = neighbor.playerId;
    } else if (neighbor.playerId !== playerId) {
      broken = true;
    }
  });
  return broken || neighbors < grid.neighborOffsets.length ? null : playerId;
}

/** Joueur qui encercle cette cellule. */
export function surroundingPlayer(
  board: BoardState,
  cell: Readonly<CellState>,
): PlayerId | null {
  return surroundingPlayerAt(board, indexOf(board, cell.x, cell.y));
}

/** Joueur qui remplit la condition de capture de la cellule ce cycle-ci. */
export function captorOf(
  board: BoardState,
  cell: Readonly<CellState>,
  condition: Readonly<CaptureCondition>,
): PlayerId | null {
  switch (condition.type) {
    case "surrounded":
      return surroundingPlayer(board, cell);
  }
}

/** Ce qu'un cycle fait d'une capture en cours. */
export type CaptureStep =
  /** Personne ne remplit la condition, ou son propriétaire seulement. */
  | { readonly type: "idle" }
  /** `playerId` la remplit depuis `cycles` cycles de suite. */
  | {
      readonly type: "progress";
      readonly playerId: PlayerId;
      readonly cycles: number;
    }
  /** `playerId` l'a remplie assez longtemps : la cellule est à lui. */
  | { readonly type: "captured"; readonly playerId: PlayerId };

/**
 * Règle de capture, pour un cycle : le joueur qui remplit la condition
 * avance d'un cycle, ou repart de 1 s'il vient de prendre la place d'un
 * autre. Un cycle où personne ne la remplit efface tout : les cycles doivent
 * se suivre. Le propriétaire de la cellule n'a rien à capturer.
 */
export function captureStep(
  ownerId: PlayerId,
  captorId: PlayerId | null,
  progress: Readonly<BehaviorInstance["state"]>,
  condition: Readonly<CaptureCondition>,
): CaptureStep {
  if (captorId === null || captorId === ownerId) return { type: "idle" };
  const cycles =
    progress?.kind === "capture-progress" && progress.playerId === captorId
      ? progress.cycles + 1
      : 1;
  return cycles >= condition.cycles
    ? { type: "captured", playerId: captorId }
    : { type: "progress", playerId: captorId, cycles };
}
