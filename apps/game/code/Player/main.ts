import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  PlayerIndexResource,
  SelectedPlayerResource,
  TeamCatalogResource,
} from "../Core/Contracts/Player.contract";
import { DEFAULT_TEAMS, type TeamConfig } from "./constants";
import {
  createPlayerBalance,
  type PlayerBalanceConfig,
} from "./Definitions/PlayerBalance";
import { PlayerBalanceResource } from "./Resources/PlayerBalance.resource";
import { PlayerUiEvents } from "./Resources/PlayerUiEvents.resource";
import { StaminaLedgerResource } from "./Resources/StaminaLedger.resource";
import {
  createLocalPlayerConfigs,
  createTeamCatalog,
  spawnPlayers,
} from "./Storage/PlayerRoster";
import { STAMINA_LEDGER } from "./Storage/StaminaLedger";
import { PlayerSelectionSystem } from "./Systems/PlayerSelection.system";
import { StaminaRecoverySystem } from "./Systems/StaminaRecovery.system";
import type { LocalPlayerConfig, PlayerConfig } from "./Types/PlayerUi.type";

export interface PlayerFeatureConfig {
  /** Surcharge du premier joueur local quand `players` est absent. */
  readonly primary?: PlayerConfig;
  readonly players?: ReadonlyArray<LocalPlayerConfig>;
  readonly teams?: ReadonlyArray<TeamConfig>;
  readonly balance?: PlayerBalanceConfig;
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
  const world = runtime.world;
  PlayerUiEvents.install(world);
  const index = spawnPlayers(world, players, teams);

  runtime
    .addResource(PlayerBalanceResource, createPlayerBalance(config.balance))
    .addResource(TeamCatalogResource, teams)
    .addResource(PlayerIndexResource, index)
    .addResource(StaminaLedgerResource, STAMINA_LEDGER)
    .addResource(SelectedPlayerResource, {
      entity: index.get(players[0].id)!,
    })
    .addSystem(new PlayerSelectionSystem())
    .addSystem(new StaminaRecoverySystem());
}

export type { PlayerConfig } from "./Types/PlayerUi.type";
export type { PlayerBalanceConfig } from "./Definitions/PlayerBalance";
export {
  StaminaLedgerResource,
  type StaminaLedger,
} from "./Resources/StaminaLedger.resource";
export { PlayerUiEvents };
