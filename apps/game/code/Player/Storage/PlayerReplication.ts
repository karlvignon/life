import type { PlayerId } from "@/server/src/content/players";
import {
  PlayerIndexResource,
  StaminaComponentType,
} from "../../Core/Contracts/Player.contract";
import type { World } from "../../Core/ECS/World";

/**
 * Ce qui se réplique d'un joueur : sa stamina. Son identité, son équipe et
 * sa stamina maximale viennent de la configuration de la partie, identique
 * chez l'autorité et chez ses répliques.
 */
export interface PlayerReplica {
  readonly playerId: PlayerId;
  readonly stamina: number;
}

/** Aligne la stamina d'une réplique ; un joueur inconnu est ignoré. */
export function applyPlayers(
  world: World,
  players: ReadonlyArray<PlayerReplica>,
): void {
  const index = world.resources.get(PlayerIndexResource);
  for (const { playerId, stamina } of players) {
    const entity = index.get(playerId);
    const component =
      entity === undefined
        ? undefined
        : world.getComponent(entity, StaminaComponentType);
    if (component && component.current !== stamina) {
      component.current = stamina;
    }
  }
}
