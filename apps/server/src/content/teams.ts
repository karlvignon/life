import type { PlayerId } from "./players";

export type TeamId = string;

/** Équipe d'une cellule qui n'est à aucun joueur : aucune équipe de la partie. */
export const NEUTRAL_TEAM_ID: TeamId = "@neutral";

export interface TeamReference {
  readonly id: TeamId;
  readonly label: string;
  readonly color: number;
}

export interface TeamResolver {
  getPlayerTeam(playerId: PlayerId): Readonly<TeamReference> | null;
}
