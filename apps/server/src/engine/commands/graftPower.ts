import type { Card, CardGraft } from "@/shared/content/cards/Card";
import type { CellOffset } from "@/shared/content/map/grid";
import { cellAt, indexOf, isInside } from "../board/board";
import { canPlay, completePlay } from "../cards/payment";
import { matchContent } from "../content";
import type { PlayerState } from "../player/player";
import type { CommandResult, MatchState } from "../types";

/**
 * Joue une carte behavior : donne son pouvoir à la cellule vivante de la case
 * visée, ou rien du tout. C'est la branche de `playCard` pour ces cartes : la
 * main et l'orientation y sont déjà vérifiées.
 *
 * Toute cellule d'une famille du pouvoir convient, à n'importe qui et où que
 * ce soit : ni propriétaire, ni portée de semis. Le pouvoir est ensuite celui
 * de la cellule : il agit pour son camp, s'hérite et se tait comme les autres.
 * Ses effets de naissance se déclenchent à la règle de vie de ce pas
 * (`lifecycleSystem`), ou à sa taille adulte si elle pousse.
 */
export function graftPower(
  state: MatchState,
  player: PlayerState,
  card: Card,
  { power, behavior }: CardGraft,
  { x, y, commandId }: CellOffset & { readonly commandId: string },
): CommandResult {
  // 1. Vérifications : aucune modification de l'état ici.
  const { board } = state;
  if (!isInside(board, x, y)) return { ok: false, code: "CELL_OUT_OF_BOUNDS" };
  const cell = cellAt(board, x, y);
  if (!cell) return { ok: false, code: "TARGET_NO_CELL" };
  const { familyId } = matchContent(state).essences.get(cell.essenceId);
  if (!power.familyIds.includes(familyId)) {
    return { ok: false, code: "TARGET_WRONG_FAMILY" };
  }
  if (
    cell.behaviors.some(({ behaviorId }) => behaviorId === behavior.behaviorId)
  ) {
    return { ok: false, code: "TARGET_HAS_POWER" };
  }
  if (!canPlay(state, player, card)) {
    return { ok: false, code: "NOT_ENOUGH_STAMINA" };
  }

  // 2. Modifications : ne peuvent plus échouer.
  const index = indexOf(board, x, y);
  cell.behaviors = [...cell.behaviors, behavior];
  board.touched.add(index);
  state.plants.grafts.push({
    index,
    lifeId: cell.lifeId,
    behaviorId: behavior.behaviorId,
  });
  return completePlay(state, player, card, commandId);
}
