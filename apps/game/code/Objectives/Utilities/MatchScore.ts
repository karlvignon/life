import type { TeamId, TeamReference } from "@/server/src/content/teams";
import type {
  MatchBannerView,
  ScoreboardView,
  TeamScoreLine,
} from "../Types/ObjectivesUi.type";

export const VICTORY_TITLE = "Victory";
export const DEFEAT_TITLE = "Defeat";

/** Points de chaque équipe, dans l'ordre du catalogue. */
export function teamScores(
  teams: Iterable<Readonly<TeamReference>>,
  players: Iterable<{ readonly teamId: TeamId; readonly points: number }>,
): TeamScoreLine[] {
  const points = new Map<TeamId, number>();
  for (const player of players) {
    points.set(player.teamId, (points.get(player.teamId) ?? 0) + player.points);
  }
  return [...teams].map(({ id, label, color }) => ({
    teamId: id,
    label,
    color,
    points: points.get(id) ?? 0,
  }));
}

/** Tableau des scores ; `null` pour une partie sans objectif. */
export function presentScoreboard(
  lines: ReadonlyArray<TeamScoreLine>,
  goal: number | null,
): ScoreboardView | null {
  return goal === null ? null : { lines, goal };
}

/**
 * Bandeau de fin de partie, vu par un joueur de l'équipe `viewerTeamId` ;
 * `null` tant que personne n'a gagné.
 */
export function presentMatchBanner(
  winner: Readonly<TeamReference> | undefined,
  viewerTeamId: TeamId,
): MatchBannerView | null {
  if (!winner) return null;
  return {
    title: winner.id === viewerTeamId ? VICTORY_TITLE : DEFEAT_TITLE,
    subtitle: `${winner.label} wins the match`,
    color: winner.color,
  };
}
