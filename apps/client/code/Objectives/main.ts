import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { ObjectivesResource } from "./Resources/Objectives.resource";

/** Ce qu'une équipe doit tenir pour gagner. */
export interface VictoryConfig {
  readonly sacredTrees: number;
}

export interface ObjectivesConfig {
  /** Objectif de la partie ; absent : elle n'a pas de fin. */
  readonly victory?: VictoryConfig;
}

/**
 * Objectifs de la partie, reçus du serveur : ce qu'il faut tenir pour
 * gagner, les points de chaque joueur et l'équipe gagnante. Personne n'a de
 * point au lancement : la première trame dit où en est la partie.
 */
export function installObjectivesState(
  runtime: GameRuntime,
  config: ObjectivesConfig = {},
): void {
  runtime.addResource(ObjectivesResource, {
    sacredTreesToWin: config.victory?.sacredTrees ?? null,
    points: new Map(),
    winnerTeamId: null,
  });
}

export {
  ObjectivesResource,
  type Objectives,
} from "./Resources/Objectives.resource";
export {
  applyObjectives,
  type ObjectivesReplica,
} from "./Utilities/ObjectivesReplication";
export { OBJECTIVES_SYSTEMS } from "./SystemNames";
