import type { PlayerId } from "@/server/src/content/players";
import type { TeamId } from "@/server/src/content/teams";
import { defineResource } from "../../Core/ECS/ComponentType";

/**
 * Où en est la partie, telle que le serveur la tient
 * (`apps/server/src/engine/objectives/objectives.ts`) : l'objectif, fixé au
 * lancement, les points de chaque joueur et l'équipe gagnante.
 *
 * Écrivain : la réplication (`applyObjectives`). Le client ne compte aucun
 * point et ne décide d'aucune victoire.
 */
export interface Objectives {
  /** Sacred-trees qu'une équipe doit tenir pour gagner ; `null` : aucune fin. */
  readonly sacredTreesToWin: number | null;
  /** Points de chaque joueur qui en a ; un joueur absent en a zéro. */
  readonly points: Map<PlayerId, number>;
  /** Équipe gagnante ; `null` tant que la partie se joue. */
  winnerTeamId: TeamId | null;
}

export const ObjectivesResource =
  defineResource<Objectives>("objectives.state");
