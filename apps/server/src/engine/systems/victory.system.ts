import { SACRED_TREE_ESSENCE_ID } from "@/shared/content/fixtures";
import type { TeamId } from "@/shared/content/teams";
import { isOver } from "../objectives/objectives";
import type { MatchState } from "../types";

/**
 * Décide du vainqueur : la première équipe dont les joueurs tiennent, à eux
 * tous, autant de sacred-trees que la partie en demande. Un sacred-tree est
 * tenu par le joueur qui l'a capturé, tant que personne ne le lui reprend.
 *
 * Une capture ne se fait qu'à l'ouverture d'un cycle : c'est là que le
 * vainqueur se décide. Si deux équipes atteignent le seuil au même cycle,
 * l'ordre des équipes de la partie les départage.
 */
export function victorySystem(state: MatchState): void {
  const { victory } = state.rules;
  if (!victory || isOver(state.objectives) || !state.clock.cycleOpened) return;

  const held = new Map<TeamId, number>();
  for (const cell of state.board.cells.values()) {
    if (cell.essenceId !== SACRED_TREE_ESSENCE_ID) continue;
    const owner = state.players.get(cell.playerId);
    if (owner) held.set(owner.teamId, (held.get(owner.teamId) ?? 0) + 1);
  }
  const winner = state.rules.teams.find(
    ({ id }) => (held.get(id) ?? 0) >= victory.sacredTrees,
  );
  if (winner) state.objectives.winnerTeamId = winner.id;
}
