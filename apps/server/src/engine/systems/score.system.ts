import type { PlayerId } from "@/shared/content/players";
import { matchContent } from "../content";
import type { MatchState } from "../types";

/**
 * Compte les points de chaque joueur : ce que valent les comportements
 * `cell.score` des cellules qu'il possède. Recalculé du plateau à chaque
 * pas : une cellule qui change de main, meurt ou disparaît déplace ses
 * points sans qu'aucune règle ait à y penser.
 */
export function scoreSystem(state: MatchState): void {
  const { behaviors } = matchContent(state);
  const points = new Map<PlayerId, number>();
  for (const cell of state.board.cells.values()) {
    if (!state.players.has(cell.playerId)) continue;
    for (const { behaviorId } of cell.behaviors) {
      const definition = behaviors.find(behaviorId);
      if (definition?.kind !== "cell.score" || definition.points === 0) {
        continue;
      }
      points.set(
        cell.playerId,
        (points.get(cell.playerId) ?? 0) + definition.points,
      );
    }
  }
  if (!sameCounts(points, state.objectives.points)) {
    state.objectives.points = points;
  }
}

function sameCounts(
  left: ReadonlyMap<PlayerId, number>,
  right: ReadonlyMap<PlayerId, number>,
): boolean {
  if (left.size !== right.size) return false;
  for (const [playerId, count] of left) {
    if (right.get(playerId) !== count) return false;
  }
  return true;
}
