import type { PlayerId } from "@/server/src/content/players";
import type { TeamId } from "@/server/src/content/teams";
import type { World } from "../../Core/ECS/World";
import { ObjectivesResource } from "../Resources/Objectives.resource";

/**
 * Ce qui se réplique des objectifs : les points des joueurs et l'équipe
 * gagnante. L'objectif lui-même vient des règles de la partie, identiques
 * chez l'autorité et chez ses répliques.
 */
export interface ObjectivesReplica {
  readonly points: ReadonlyArray<{
    readonly playerId: PlayerId;
    readonly points: number;
  }>;
  /** `null` tant que la partie se joue. */
  readonly winnerTeamId: TeamId | null;
}

/**
 * Aligne les objectifs d'une réplique sur ceux de l'autorité. Rien n'est
 * écrit tant que rien ne change ; un joueur sans point sort de la table.
 */
export function applyObjectives(
  world: World,
  replica: ObjectivesReplica,
): void {
  const objectives = world.resources.get(ObjectivesResource);
  const scoring = new Set<PlayerId>();
  for (const { playerId, points } of replica.points) {
    if (points === 0) continue;
    scoring.add(playerId);
    if (objectives.points.get(playerId) !== points) {
      objectives.points.set(playerId, points);
    }
  }
  for (const playerId of [...objectives.points.keys()]) {
    if (!scoring.has(playerId)) objectives.points.delete(playerId);
  }
  if (objectives.winnerTeamId !== replica.winnerTeamId) {
    objectives.winnerTeamId = replica.winnerTeamId;
  }
}
