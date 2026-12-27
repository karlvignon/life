import { defineResource } from "../../Core/ECS/ComponentType";
import type { ReplicationFrame } from "../Types/Protocol.type";

/**
 * Côté réplique : trames reçues de l'autorité, dans leur ordre d'arrivée,
 * en attente de `net.replication-apply`. La session y dépose entre deux
 * frames ; le système est seul à la vider.
 */
export interface ReplicationInbox {
  readonly frames: ReplicationFrame[];
  /** Pas de la dernière trame appliquée ; -1 avant la première. */
  appliedTick: number;
}

export function createReplicationInbox(): ReplicationInbox {
  return { frames: [], appliedTick: -1 };
}

export const ReplicationInboxResource = defineResource<ReplicationInbox>(
  "net.replication-inbox",
);
