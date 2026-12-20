import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamId, TeamReference } from "@/shared/contracts/Team";
import {
  PlayerIdentityComponentType,
  PlayerIndexResource,
  SelectedPlayerResource,
  StaminaComponentType,
  TeamCatalogResource,
  TeamMembershipComponentType,
} from "../Core/Contracts/Player.contract";
import type { EntityId } from "../Core/ECS/EntityId";
import { createUiLayer } from "../Core/Rendering/UiLayer";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { uiEvents } from "../Core/Runtime/RuntimeResources";
import {
  BLUE_TEAM_ID,
  DEFAULT_TEAMS,
  RED_TEAM_ID,
  type TeamConfig,
} from "./constants";
import { PlayerSelectorRenderer } from "./Rendering/PlayerSelector.renderer";
import { StaminaRenderer } from "./Rendering/Stamina.renderer";
import { PlayerHudViewResource } from "./Resources/PlayerHudView.resource";
import { PlayerHudRenderSystem } from "./Systems/PlayerHudRender.system";
import { PlayerSelectionSystem } from "./Systems/PlayerSelection.system";
import { StaminaRecoverySystem } from "./Systems/StaminaRecovery.system";
import {
  DEFAULT_PLAYER_ID,
  FOURTH_LOCAL_PLAYER_ID,
  SECOND_LOCAL_PLAYER_ID,
  THIRD_LOCAL_PLAYER_ID,
  type LocalPlayerConfig,
  type PlayerConfig,
  type PlayerEventMap,
  type PlayerSelectionOption,
} from "./Types/PlayerUi.type";
import { createStamina } from "./Utilities/Stamina";

export interface PlayerFeatureConfig {
  /** Surcharge du premier joueur local quand `players` est absent. */
  readonly primary?: PlayerConfig;
  readonly players?: ReadonlyArray<LocalPlayerConfig>;
  readonly teams?: ReadonlyArray<TeamConfig>;
}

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

/**
 * Crée une entité par joueur (identité, stamina, équipe) et sélectionne le
 * premier. Aucune dépendance à l'affichage.
 */
export function registerPlayerFeature(
  runtime: GameRuntime,
  config: PlayerFeatureConfig = {},
): void {
  const teams = createTeamCatalog(config.teams ?? DEFAULT_TEAMS);
  const players = config.players ?? createLocalPlayerConfigs(config.primary);
  if (players.length === 0) {
    throw new RangeError("player roster must not be empty");
  }

  const world = runtime.world;
  const index = new Map<PlayerId, EntityId>();
  for (const player of players) {
    const label = player.label ?? player.id;
    if (!player.id.trim()) throw new RangeError("player id must not be empty");
    if (!label.trim()) throw new RangeError("player label must not be empty");
    if (index.has(player.id)) {
      throw new RangeError(`Duplicate player id: ${player.id}`);
    }
    if (!teams.has(player.teamId)) {
      throw new RangeError(`Unknown team id: ${player.teamId}`);
    }
    const stamina = createStamina(player);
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

  runtime
    .addResource(TeamCatalogResource, teams)
    .addResource(PlayerIndexResource, index)
    .addResource(SelectedPlayerResource, {
      entity: index.get(players[0].id)!,
    })
    .addSystem(new PlayerSelectionSystem())
    .addSystem(new StaminaRecoverySystem());
}

/** Sélecteur de joueur et jauge de stamina PixiJS. */
export function registerPlayerHud(runtime: GameRuntime): void {
  const world = runtime.world;
  const teams = world.resources.get(TeamCatalogResource);
  const options: PlayerSelectionOption[] = [
    ...world.query(PlayerIdentityComponentType, TeamMembershipComponentType),
  ].map(([, identity, membership]) => {
    const team = teams.get(membership.teamId)!;
    return {
      id: identity.playerId,
      label: identity.label,
      teamId: team.id,
      teamLabel: team.label,
      teamColor: team.color,
    };
  });

  const layer = createUiLayer(runtime, "playerHudLayer");
  const selector = new PlayerSelectorRenderer(
    options,
    uiEvents<PlayerEventMap>(world),
  );
  const stamina = new StaminaRenderer();
  layer.addChild(selector, stamina);
  runtime
    .addResource(PlayerHudViewResource, {
      layer,
      selector,
      stamina,
      renderedPlayer: null,
      renderedStamina: Number.NaN,
      renderedScreenRevision: -1,
    })
    .addSystem(new PlayerHudRenderSystem());
}

function createTeamCatalog(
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

export { PlayerSelectionSystem, StaminaRecoverySystem, PlayerHudRenderSystem };
export {
  canSpendStamina,
  createStamina,
  recoverStamina,
  trySpendStamina,
} from "./Utilities/Stamina";
export {
  BLUE_TEAM_COLOR,
  BLUE_TEAM_ID,
  DEFAULT_TEAMS,
  RED_TEAM_COLOR,
  RED_TEAM_ID,
} from "./constants";
export {
  DEFAULT_PLAYER_ID,
  FOURTH_LOCAL_PLAYER_ID,
  SECOND_LOCAL_PLAYER_ID,
  THIRD_LOCAL_PLAYER_ID,
} from "./Types/PlayerUi.type";
export type {
  LocalPlayerConfig,
  PlayerConfig,
  PlayerSelectionOption,
  StaminaSnapshot,
} from "./Types/PlayerUi.type";
