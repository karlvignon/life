import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamId, TeamReference } from "@/shared/contracts/Team";
import { defineComponent, defineResource } from "../ECS/ComponentType";
import type { EntityId } from "../ECS/EntityId";
import type { World } from "../ECS/World";

/**
 * Joueurs et équipes, lus par Cards, Map et l'affichage.
 * Propriétaire : Player, qui crée les entités à l'enregistrement.
 *
 * | Donnée                   | Écrivain                                         |
 * | ------------------------ | ------------------------------------------------ |
 * | `PlayerIdentity`         | personne après la création                       |
 * | `TeamMembership`         | personne après la création                       |
 * | `Stamina`                | Player seul : récupération, et `StaminaLedger`   |
 * |                          | pour toute dépense demandée par une autre feature |
 * | `PlayerIndexResource`    | personne après la création                       |
 * | `TeamCatalogResource`    | personne après la création                       |
 * | `SelectedPlayerResource` | `player.selection`                               |
 *
 * `SelectedPlayerResource` est un état d'entrée du client : quel joueur local
 * tient la souris. Une commande porte toujours son `playerId` ; la simulation
 * ne déduit jamais l'auteur d'une action de cette ressource.
 */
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

/** Joueur local actif : état d'entrée du client, pas une autorité. */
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
