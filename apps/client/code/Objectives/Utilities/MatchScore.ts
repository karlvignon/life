import type { TeamId, TeamReference } from "@/shared/content/teams";
import { teamLabelMessage } from "../../Core/I18n/content";
import { message, type Message } from "../../Core/I18n/Message";
import type {
  MatchBannerView,
  ScoreboardView,
  TeamScoreLine,
} from "../Types/ObjectivesUi.type";

export const VICTORY_TITLE = message("objectives:banner.victory");
export const DEFEAT_TITLE = message("objectives:banner.defeat");

/** Nom d'une équipe : un texte du contenu de jeu. */
export function teamLabel(team: Readonly<TeamReference>): Message {
  return teamLabelMessage(team.id, team.label);
}

/** Points de chaque équipe, dans l'ordre du catalogue. */
export function teamScores(
  teams: Iterable<Readonly<TeamReference>>,
  players: Iterable<{ readonly teamId: TeamId; readonly points: number }>,
): TeamScoreLine[] {
  const points = new Map<TeamId, number>();
  for (const player of players) {
    points.set(player.teamId, (points.get(player.teamId) ?? 0) + player.points);
  }
  return [...teams].map((team) => ({
    teamId: team.id,
    label: teamLabel(team),
    color: team.color,
    points: points.get(team.id) ?? 0,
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
    subtitle: message("objectives:banner.winner", { team: teamLabel(winner) }),
    color: winner.color,
  };
}
