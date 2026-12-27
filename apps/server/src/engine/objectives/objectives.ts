import type { PlayerId } from "@/shared/content/players";
import type { TeamId } from "@/shared/content/teams";

/**
 * Où en est la partie : ce que chaque joueur a marqué, et qui l'a gagnée.
 *
 * Les points se déduisent du plateau (`scoreSystem`) : ils ne sont jamais
 * ajoutés ni retirés à la main. Une partie gagnée ne se joue plus.
 */
export interface ObjectivesState {
  /** Points de chaque joueur qui en a ; un joueur absent en a zéro. */
  points: Map<PlayerId, number>;
  /** Équipe gagnante ; null tant que la partie se joue. */
  winnerTeamId: TeamId | null;
}

/** Ce qu'il faut pour gagner ; fixé au lancement. */
export interface VictoryRules {
  /** Sacred-trees qu'une équipe doit tenir. */
  readonly sacredTrees: number;
}

export function createObjectives(): ObjectivesState {
  return { points: new Map(), winnerTeamId: null };
}

export function pointsOf(
  objectives: ObjectivesState,
  playerId: PlayerId,
): number {
  return objectives.points.get(playerId) ?? 0;
}

export function isOver(objectives: ObjectivesState): boolean {
  return objectives.winnerTeamId !== null;
}
