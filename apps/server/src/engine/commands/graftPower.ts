import type { Card, CardGraft } from "@/shared/content/cards/Card";
import type { CellOffset } from "@/shared/content/map/grid";
import { gridOf, indexOf, isInside, type CellState } from "../board/board";
import { canPlay, completePlay } from "../cards/payment";
import { matchContent } from "../content";
import type { PlayerState } from "../player/player";
import type { CommandResult, MatchState } from "../types";

/**
 * Joue une carte behavior : donne son pouvoir aux cellules vivantes de sa
 * zone, ou rien du tout. La zone est la case visée, et ce qui l'entoure selon
 * la capacité de la carte (`Card.graftRange`). C'est la branche de `playCard` pour ces cartes : la
 * main y est déjà vérifiée.
 *
 * Toute cellule d'une famille du pouvoir convient, à n'importe qui et où que
 * ce soit : ni propriétaire, ni portée de semis. Il en faut une dans la zone,
 * pas forcément sur la case visée ; les autres restent comme elles sont. Le pouvoir est ensuite celui
 * de la cellule : il agit pour son camp, s'hérite et se tait comme les autres.
 * Ses effets d'apparition se déclenchent au même pas, que la cellule pousse ou
 * non. Ses effets de naissance se déclenchent à la règle de vie de ce pas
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
  const cells: CellState[] = [];
  gridOf(board).forEachIndexWithinRange(x, y, card.graftRange, (index) => {
    const cell = board.cells.get(index);
    if (cell) cells.push(cell);
  });
  if (cells.length === 0) return { ok: false, code: "TARGET_NO_CELL" };
  const { essences } = matchContent(state);
  const accepting = cells.filter(({ essenceId }) =>
    power.familyIds.includes(essences.get(essenceId).familyId),
  );
  if (accepting.length === 0) return { ok: false, code: "TARGET_WRONG_FAMILY" };
  const targets = accepting.filter(
    ({ behaviors }) =>
      !behaviors.some(({ behaviorId }) => behaviorId === behavior.behaviorId),
  );
  if (targets.length === 0) return { ok: false, code: "TARGET_HAS_POWER" };
  if (!canPlay(state, player, card)) {
    return { ok: false, code: "NOT_ENOUGH_STAMINA" };
  }

  // 2. Modifications : ne peuvent plus échouer.
  for (const cell of targets) {
    const index = indexOf(board, cell.x, cell.y);
    cell.behaviors = [...cell.behaviors, behavior];
    board.touched.add(index);
    state.plants.grafts.push({
      index,
      lifeId: cell.lifeId,
      behaviorId: behavior.behaviorId,
      appeared: false,
    });
  }
  return completePlay(state, player, card, commandId);
}
