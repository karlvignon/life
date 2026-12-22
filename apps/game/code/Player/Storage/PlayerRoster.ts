import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamId, TeamReference } from "@/shared/contracts/Team";
import {
  PlayerIdentityComponentType,
  StaminaComponentType,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { BLUE_TEAM_ID, RED_TEAM_ID, type TeamConfig } from "../constants";
import {
  DEFAULT_PLAYER_ID,
  FOURTH_LOCAL_PLAYER_ID,
  SECOND_LOCAL_PLAYER_ID,
  THIRD_LOCAL_PLAYER_ID,
  type LocalPlayerConfig,
  type PlayerConfig,
} from "../Types/PlayerUi.type";
import { createStamina } from "../Utilities/Stamina";

/** Deux équipes de deux joueurs locaux, comme en partie de test. */
export function createLocalPlayerConfigs(
  primary: PlayerConfig = {},
): ReadonlyArray<LocalPlayerConfig> {
  return Object.freeze([
    {
      ...primary,
      id: primary.id ?? DEFAULT_PLAYER_ID,
      label: primary.label ?? "Player 1",
      teamId: BLUE_TEAM_ID,
    },
    { id: SECOND_LOCAL_PLAYER_ID, label: "Player 2", teamId: BLUE_TEAM_ID },
    { id: THIRD_LOCAL_PLAYER_ID, label: "Player 3", teamId: RED_TEAM_ID },
    { id: FOURTH_LOCAL_PLAYER_ID, label: "Player 4", teamId: RED_TEAM_ID },
  ]);
}

export function createTeamCatalog(
  configs: ReadonlyArray<TeamConfig>,
): ReadonlyMap<TeamId, Readonly<TeamReference>> {
  const teams = new Map<TeamId, Readonly<TeamReference>>();
  for (const { id, label, color } of configs) {
    if (!id.trim()) throw new RangeError("team id must not be empty");
    if (!label.trim()) throw new RangeError("team label must not be empty");
    if (!Number.isSafeInteger(color) || color < 0) {
      throw new RangeError("team color must be a non-negative safe integer");
    }
    if (teams.has(id)) throw new RangeError(`Duplicate team id: ${id}`);
    teams.set(id, Object.freeze({ id, label, color }));
  }
  return teams;
}

/**
 * Gabarit d'un joueur : identité, stamina, équipe. Valide tout l'effectif
 * avant de créer la première entité.
 */
export function spawnPlayers(
  world: World,
  players: ReadonlyArray<LocalPlayerConfig>,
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
