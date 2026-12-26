import type { PlayerId } from "@/server/src/content/players";
import type { TeamId, TeamReference } from "@/server/src/content/teams";
import {
  PlayerIdentityComponentType,
  StaminaComponentType,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import type { RosterPlayerConfig } from "@/server/src/content/roster";
import { createStamina } from "../Utilities/Stamina";

/**
 * Gabarit d'un joueur : identité, stamina, équipe. Valide tout l'effectif
 * avant de créer la première entité.
 */
export function spawnPlayers(
  world: World,
  players: ReadonlyArray<RosterPlayerConfig>,
  teams: ReadonlyMap<TeamId, Readonly<TeamReference>>,
): Map<PlayerId, EntityId> {
  if (players.length === 0) {
    throw new RangeError("player roster must not be empty");
  }
  const seen = new Set<PlayerId>();
  const validated = players.map((player) => {
    const label = player.label ?? player.id;
    if (!player.id.trim()) throw new RangeError("player id must not be empty");
    if (!label.trim()) throw new RangeError("player label must not be empty");
    if (seen.has(player.id)) {
      throw new RangeError(`Duplicate player id: ${player.id}`);
    }
    if (!teams.has(player.teamId)) {
      throw new RangeError(`Unknown team id: ${player.teamId}`);
    }
    seen.add(player.id);
    return { player, label, stamina: createStamina(player) };
  });

  const index = new Map<PlayerId, EntityId>();
  for (const { player, label, stamina } of validated) {
    const entity = world.createEntity();
    world.addComponent(
      entity,
      PlayerIdentityComponentType,
      Object.freeze({ playerId: player.id, label }),
    );
    world.addComponent(entity, StaminaComponentType, stamina);
    world.addComponent(
      entity,
      TeamMembershipComponentType,
      Object.freeze({ teamId: player.teamId }),
    );
    index.set(player.id, entity);
  }
  return index;
}
