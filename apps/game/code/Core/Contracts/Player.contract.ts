import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamId, TeamReference } from "@/shared/contracts/Team";
import { defineComponent, defineResource } from "../ECS/ComponentType";
import type { EntityId } from "../ECS/EntityId";
import type { World } from "../ECS/World";

export interface PlayerIdentityComponent {
  readonly playerId: PlayerId;
  readonly label: string;
}

export interface StaminaComponent {
  current: number;
  readonly maximum: number;
}

export interface TeamMembershipComponent {
  readonly teamId: TeamId;
}

export const PlayerIdentityComponentType =
  defineComponent<PlayerIdentityComponent>("core.player-identity");
export const StaminaComponentType =
  defineComponent<StaminaComponent>("core.stamina");
export const TeamMembershipComponentType =
  defineComponent<TeamMembershipComponent>("core.team-membership");

/** Joueur local qui signe les prochaines poses. */
export interface SelectedPlayer {
  entity: EntityId;
}

export const SelectedPlayerResource = defineResource<SelectedPlayer>(
  "core.selected-player",
);
export const PlayerIndexResource =
  defineResource<Map<PlayerId, EntityId>>("core.player-index");
export const TeamCatalogResource =
  defineResource<ReadonlyMap<TeamId, Readonly<TeamReference>>>(
    "core.team-catalog",
  );

export interface PlayerReference {
  readonly entity: EntityId;
  readonly playerId: PlayerId;
  readonly teamId: TeamId;
}

export function selectedPlayer(world: World): PlayerReference {
  const { entity } = world.resources.get(SelectedPlayerResource);
  return {
    entity,
    playerId: world.requireComponent(entity, PlayerIdentityComponentType)
      .playerId,
    teamId: world.requireComponent(entity, TeamMembershipComponentType).teamId,
  };
}
