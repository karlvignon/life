import { DEFAULT_GRID_HEIGHT, DEFAULT_GRID_WIDTH } from "./mapGrid";
import {
  DEFAULT_MAXIMUM_STAMINA,
  DEFAULT_STAMINA_RECOVERY_PER_CYCLE,
} from "./playerBalance";
import { DEFAULT_ROSTER_SHAPE } from "./roster";
import type { SimulationSpeedConfig } from "./simulationSpeed";

/** Un réglage de lobby : un entier borné, avec son libellé et son défaut. */
export interface LobbyConfigField {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly default: number;
  /** De combien un formulaire le fait varier d'un cran. */
  readonly step: number;
}

/**
 * Tous les réglages d'un lobby, à un seul endroit. Le serveur en tire la
 * validation de ce qu'un client demande, le panneau dev en tire son
 * formulaire. Ajouter un réglage : une ligne ici, puis sa traduction en
 * règle de partie.
 */
export const LOBBY_CONFIG_FIELDS = {
  teamCount: {
    label: "Teams",
    min: 1,
    max: 8,
    default: DEFAULT_ROSTER_SHAPE.teamCount,
    step: 1,
  },
  playersPerTeam: {
    label: "Players per team",
    min: 1,
    max: 4,
    default: DEFAULT_ROSTER_SHAPE.playersPerTeam,
    step: 1,
  },
  gridWidth: {
    label: "Map width",
    min: 10,
    max: 200,
    default: DEFAULT_GRID_WIDTH,
    step: 10,
  },
  gridHeight: {
    label: "Map height",
    min: 10,
    max: 200,
    default: DEFAULT_GRID_HEIGHT,
    step: 10,
  },
  staminaRecoveryPerCycle: {
    label: "Stamina per cycle",
    min: 0,
    max: DEFAULT_MAXIMUM_STAMINA,
    default: DEFAULT_STAMINA_RECOVERY_PER_CYCLE,
    step: 1,
  },
} as const satisfies Record<string, LobbyConfigField>;

export type LobbyConfigKey = keyof typeof LOBBY_CONFIG_FIELDS;

/** Configuration d'un lobby : une valeur par réglage. Donnée sérialisable. */
export type LobbyConfig = { readonly [Key in LobbyConfigKey]: number };

export const LOBBY_CONFIG_KEYS = Object.freeze(
  Object.keys(LOBBY_CONFIG_FIELDS) as LobbyConfigKey[],
);

export const DEFAULT_LOBBY_CONFIG: LobbyConfig = Object.freeze(
  Object.fromEntries(
    LOBBY_CONFIG_KEYS.map((key) => [key, LOBBY_CONFIG_FIELDS[key].default]),
  ) as LobbyConfig,
);

/**
 * Lit une configuration venue d'un client. Rien de ce qu'il envoie n'est
 * digne de confiance : chaque réglage est relu seul, ramené dans ses bornes,
 * et remplacé par son défaut s'il n'est pas un nombre fini. Tout champ
 * inconnu est ignoré.
 */
export function resolveLobbyConfig(raw: unknown): LobbyConfig {
  const source =
    typeof raw === "object" && raw !== null
      ? (raw as Record<string, unknown>)
      : {};
  return Object.freeze(
    Object.fromEntries(
      LOBBY_CONFIG_KEYS.map((key) => {
        const field = LOBBY_CONFIG_FIELDS[key];
        const value = source[key];
        if (typeof value !== "number" || !Number.isFinite(value)) {
          return [key, field.default];
        }
        return [
          key,
          Math.min(field.max, Math.max(field.min, Math.round(value))),
        ];
      }),
    ) as LobbyConfig,
  );
}

/** Nombre de places d'un lobby : une par joueur de l'effectif. */
export function seatCount(config: LobbyConfig): number {
  return config.teamCount * config.playersPerTeam;
}

/**
 * Bornes de vitesse de toute partie hébergée : aucun réglage de lobby ne les
 * change.
 */
export const HOSTED_SIMULATION_SPEED: Readonly<SimulationSpeedConfig> =
  Object.freeze({ initialSpeed: 1, minSpeed: 0, maxSpeed: 20 });

/**
 * Réglages de la partie que ce lobby lance. Seul endroit qui traduit un
 * réglage de lobby en règle de partie : le serveur y monte son moteur, le
 * client son affichage.
 */
export function matchSettingsOf(config: LobbyConfig) {
  return {
    simulation: HOSTED_SIMULATION_SPEED,
    roster: {
      teamCount: config.teamCount,
      playersPerTeam: config.playersPerTeam,
    },
    map: { gridWidth: config.gridWidth, gridHeight: config.gridHeight },
    gameData: { staminaRecoveryPerCycle: config.staminaRecoveryPerCycle },
  };
}
