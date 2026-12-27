import type { CellState } from "../board/board";
import type { MatchState } from "../types";
import { currentTileAttribute } from "./current";

/**
 * Vrai pour une cellule réduite au silence : l'attribut `silence` de sa case
 * est positif. Seule lecture de cet attribut.
 *
 * Le silence est celui du lieu, pas de la cellule : il vaut pour toute
 * cellule qui occupe la case, quelle que soit son équipe, y compris celle
 * qui y naît après qu'il a été posé. Il se pose par un effet `modifier:add`
 * ordinaire, et tombe avec ses modificateurs.
 *
 * Une cellule silencée n'a plus de pouvoir : ses effets de naissance, de
 * cycle et de mort ne se déclenchent pas (`createLifecycleResolution`). Ce
 * qu'elle a déjà posé reste en place.
 */
export function isSilenced(
  state: MatchState,
  cell: Readonly<Pick<CellState, "x" | "y">>,
): boolean {
  return currentTileAttribute(state, cell.x, cell.y, "silence") > 0;
}
