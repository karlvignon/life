import type { PlayerId } from "@/server/src/content/players";
import {
  ControlledPlayersResource,
  PlayerIndexResource,
  SelectedPlayerResource,
  TeamCatalogResource,
} from "../Core/Contracts/Player.contract";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import type { TeamConfig } from "@/server/src/content/roster";
import {
  createRoster,
  createTeamCatalog,
  type RosterShape,
} from "@/server/src/content/roster";
import { spawnPlayers } from "./Storage/PlayerRoster";
import type { PlayerConfig, RosterPlayerConfig } from "./Types/PlayerUi.type";
import { PlayerUiEvents } from "./Resources/PlayerUiEvents.resource";
import { PlayerSelectionSystem } from "./Systems/PlayerSelection.system";

export interface PlayerRosterConfig {
  /** Forme de l'effectif ; deux équipes de deux par défaut. */
  readonly shape?: RosterShape;
  /** Surcharge du premier joueur. */
  readonly primary?: PlayerConfig;
  /** Effectif donné tel quel, à la place de celui que la forme produit. */
  readonly players?: ReadonlyArray<RosterPlayerConfig>;
  readonly teams?: ReadonlyArray<TeamConfig>;
}

/**
 * L'effectif de la partie, identique chez l'autorité et ses répliques : une
 * entité par joueur (identité, stamina, équipe) et le catalogue des équipes.
 * Renvoie les joueurs dans l'ordre de l'effectif.
 */
export function installPlayerState(
  runtime: GameRuntime,
  config: PlayerRosterConfig = {},
): ReadonlyArray<PlayerId> {
  const roster = createRoster(config.shape, config.primary);
  const teams = createTeamCatalog(config.teams ?? roster.teams);
  const players = config.players ?? roster.players;
  const index = spawnPlayers(runtime.world, players, teams);
  runtime
    .addResource(TeamCatalogResource, teams)
    .addResource(PlayerIndexResource, index);
  return players.map(({ id }) => id);
}

export type { PlayerConfig } from "./Types/PlayerUi.type";
export type { PlayerBalanceConfig } from "@/server/src/content/playerBalance";
export { applyPlayers, type PlayerReplica } from "./Storage/PlayerReplication";
export type { RosterShape, TeamConfig } from "@/server/src/content/roster";

export interface PlayerClientConfig {
  /**
   * Joueurs que ce client peut incarner ; tout l'effectif par défaut. Le
   * premier est sélectionné au lancement.
   */
  readonly controlled?: ReadonlyArray<PlayerId>;
}

/**
 * Part cliente des joueurs : ceux que ce client incarne et celui qu'il a
 * sélectionné. À appeler après `installPlayerState`.
 */
export function registerPlayerClient(
  runtime: GameRuntime,
  config: PlayerClientConfig = {},
): void {
  const index = runtime.world.resources.get(PlayerIndexResource);
  PlayerUiEvents.install(runtime.world);
  const controlled = config.controlled ?? [...index.keys()];
  const first = controlled.length > 0 ? index.get(controlled[0]) : undefined;
  if (first === undefined) {
    throw new RangeError(
      "controlled players must name at least one player of the roster",
    );
  }
  runtime
    .addResource(ControlledPlayersResource, new Set(controlled))
    .addResource(SelectedPlayerResource, { entity: first })
    .addSystem(new PlayerSelectionSystem());
}

export { PlayerUiEvents };
