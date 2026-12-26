import type { World } from "../Core/ECS/World";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { CommandOutboxResource } from "./Resources/CommandOutbox.resource";
import {
  createReplicationInbox,
  ReplicationInboxResource,
} from "./Resources/ReplicationInbox.resource";
import { CommandUplinkSystem } from "./Systems/CommandUplink.system";
import { ReplicationApplySystem } from "./Systems/ReplicationApply.system";

import type { GameCommand, ReplicationFrame } from "./Types/Protocol.type";

export { NET_SYSTEMS } from "./SystemNames";
export type {
  GameCommand,
  GameFact,
  ReplicationFrame,
  SessionState,
  SessionWelcome,
  WorldDelta,
} from "./Types/Protocol.type";
export type { GameSession } from "./Types/GameSession.type";
export {
  frameOf,
  lobbyConfigOf,
  welcomeOf,
  type FrameOptions,
  type TouchedKeys,
} from "./Utilities/MatchFrames";

/**
 * Côté réplique de la réplication : ce que le client refait des trames lues
 * dans l'état de l'autorité (`MatchFrames`), et le chemin de ses commandes
 * dans l'autre sens. Aucun transport ici : une session (`GameSession`) porte
 * les trames et les commandes d'un bout à l'autre. S'enregistre après toutes les features dont
 * l'état se réplique.
 */
export function registerNetClient(runtime: GameRuntime): void {
  runtime
    .addResource(ReplicationInboxResource, createReplicationInbox())
    .addResource(CommandOutboxResource, [])
    .addSystem(new ReplicationApplySystem())
    .addSystem(new CommandUplinkSystem());
}

/** Dépose des trames reçues, appliquées à la prochaine frame. */
export function receiveFrames(
  world: World,
  frames: ReadonlyArray<ReplicationFrame>,
): void {
  world.resources.get(ReplicationInboxResource).frames.push(...frames);
}

/** Pas de la dernière trame appliquée, -1 avant la première. */
export function appliedTick(world: World): number {
  return world.resources.get(ReplicationInboxResource).appliedTick;
}

/** Retire et renvoie les commandes à envoyer à l'autorité. */
export function drainCommands(world: World): GameCommand[] {
  return world.resources.get(CommandOutboxResource).splice(0);
}
