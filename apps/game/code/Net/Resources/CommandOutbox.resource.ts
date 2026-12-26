import { defineResource } from "../../Core/ECS/ComponentType";
import type { GameCommand } from "../Types/Protocol.type";

/**
 * Côté réplique : commandes à envoyer à l'autorité, dans l'ordre où le
 * joueur les a demandées. `net.command-uplink` y dépose ; la session les
 * expédie après la frame.
 */
export const CommandOutboxResource =
  defineResource<GameCommand[]>("net.command-outbox");
