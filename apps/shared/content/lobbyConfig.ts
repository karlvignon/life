import { STARTING_SEED_RANGE_VALUE } from "./cards/SeedRange";
import type { LobbyPreset } from "./lobbyPresets/LobbyPreset";
import { LOBBY_PRESETS } from "./lobbyPresets/lobbyPresets";
import { STARTING_PICKUPS } from "./loots";
import type { GridKind } from "./map/grid";
import {
  DEFAULT_GRID_HEIGHT,
  DEFAULT_GRID_KIND,
  DEFAULT_GRID_WIDTH,
  GRID_KIND_LABELS,
  GRID_KINDS,
} from "./map/mapGrid";
import { scatterPlacement, type FixtureSetup } from "./matchLayout";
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
  /**
   * Pour un réglage qui choisit dans une liste : le nom de chaque valeur, de
   * `min` à `max`. Un formulaire montre ce nom à la place du nombre.
   */
  readonly choices?: ReadonlyArray<string>;
}

/**
 * Tous les réglages d'un lobby, à un seul endroit. Le serveur en tire la
 * validation de ce qu'un client demande, le panneau dev en tire son
 * formulaire. Ajouter un réglage : une ligne ici, puis sa traduction en
 * règle de partie.
 */
export const LOBBY_CONFIG_FIELDS = {
  /** 0 : aucun, le lobby suit ses réglages ; n : le n-ième de `LOBBY_PRESETS`. */
  preset: {
    label: "Preset",
    min: 0,
    max: LOBBY_PRESETS.length,
    default: 0,
    step: 1,
  },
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
  /** Forme des cases : le n-ième type de `GRID_KINDS`. */
  gridKind: {
    label: "Cells",
    min: 0,
    max: GRID_KINDS.length - 1,
    default: GRID_KINDS.indexOf(DEFAULT_GRID_KIND),
    step: 1,
    choices: GRID_KINDS.map((kind) => GRID_KIND_LABELS[kind]),
  },
  staminaRecoveryPerCycle: {
    label: "Stamina per cycle",
    min: 0,
    max: DEFAULT_MAXIMUM_STAMINA,
    default: DEFAULT_STAMINA_RECOVERY_PER_CYCLE,
    step: 1,
  },
  sacredTreeCount: {
    label: "Sacred trees",
    min: 0,
    max: 9,
    default: 3,
    step: 1,
  },
  sacredTreesToWin: {
    label: "Sacred trees to win",
    min: 1,
    max: 9,
    default: 2,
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
 * La configuration du lobby que cette demande crée. Sans preset, ce sont ses
 * réglages, lus par `boundLobbyConfig`. Avec un preset, c'est lui qui la
 * décide en entier : ses réglages, et le défaut pour ceux qu'il ne dit pas.
 */
export function resolveLobbyConfig(raw: unknown): LobbyConfig {
  const asked = boundLobbyConfig(raw);
  const preset = presetOf(asked);
  return preset
    ? Object.freeze({
        ...DEFAULT_LOBBY_CONFIG,
        ...preset.settings,
        preset: asked.preset,
      })
    : asked;
}

/** La valeur du réglage `preset` qui choisit ce preset. */
export function presetChoiceOf(preset: LobbyPreset): number {
  return LOBBY_PRESETS.indexOf(preset) + 1;
}

/** Le preset que ce lobby a choisi ; `null` s'il suit ses propres réglages. */
export function presetOf(
  config: Pick<LobbyConfig, "preset">,
): LobbyPreset | null {
  return LOBBY_PRESETS[config.preset - 1] ?? null;
}

/**
 * Lit une configuration venue d'un client, telle qu'il la demande. Rien de
 * ce qu'il envoie n'est digne de confiance : chaque réglage est relu seul,
 * ramené dans ses bornes, et remplacé par son défaut s'il n'est pas un
 * nombre fini. Tout champ inconnu est ignoré. Le preset n'est pas appliqué :
 * c'est le brouillon d'un formulaire, qui garde ses réglages sous un preset.
 */
export function boundLobbyConfig(raw: unknown): LobbyConfig {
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

/** La forme des cases de la carte de ce lobby. */
export function gridKindOf(config: Pick<LobbyConfig, "gridKind">): GridKind {
  return GRID_KINDS[config.gridKind] ?? DEFAULT_GRID_KIND;
}

/** La valeur du réglage `gridKind` qui choisit ce type de grille. */
export function gridKindChoiceOf(kind: GridKind): number {
  return GRID_KINDS.indexOf(kind);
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
    map: {
      gridWidth: config.gridWidth,
      gridHeight: config.gridHeight,
      gridKind: gridKindOf(config),
    },
    gameData: { staminaRecoveryPerCycle: config.staminaRecoveryPerCycle },
    victory: { sacredTrees: sacredTreesToWinOf(config) },
  };
}

/**
 * Sacred-trees qu'une équipe doit tenir pour gagner : jamais plus qu'il n'y
 * en a sur la carte. 0 quand le lobby n'en pose aucun : personne ne gagne.
 */
export function sacredTreesToWinOf(config: LobbyConfig): number {
  return Math.min(config.sacredTreesToWin, config.sacredTreeCount);
}

/**
 * Où un spawn peut tomber : loin des bords, pour que sa portée de semis
 * reste dans la carte, et loin des autres, pour que chacun ait sa zone.
 */
const SPAWN_PLACEMENT = scatterPlacement({
  margin: 2,
  spacing: 2 * STARTING_SEED_RANGE_VALUE + 1,
});

/**
 * Où un sacred-tree peut tomber : jamais au bord (toutes ses voisines
 * doivent exister pour qu'on l'encercle), et hors de la portée d'un spawn.
 */
const SACRED_TREE_PLACEMENT = scatterPlacement({
  margin: 2,
  spacing: STARTING_SEED_RANGE_VALUE + 1,
});

/**
 * Où un pickup peut tomber : jamais au bord (il faut pouvoir l'encercler),
 * et pas à côté d'une fixture ni d'un autre pickup.
 */
const PICKUP_PLACEMENT = scatterPlacement({ margin: 1, spacing: 3 });

/** Pickups d'un lobby dont le preset n'en écrit pas. */
const SCATTERED_PICKUPS: NonNullable<FixtureSetup["pickups"]> = Object.freeze({
  counts: STARTING_PICKUPS,
  place: PICKUP_PLACEMENT,
});

/**
 * Fixtures et pickups que ce lobby pose au lancement, et la fonction qui choisit leurs
 * cases : celles de son preset, ou tirées au hasard d'après ses réglages.
 * C'est ici qu'un positionnement s'injecte et se remplace. À part de
 * `matchSettingsOf`, qui doit rester une donnée que le client relit.
 */
export function fixtureSetupOf(config: LobbyConfig): FixtureSetup {
  return {
    pickups: SCATTERED_PICKUPS,
    ...(presetOf(config)?.fixtures ?? scatteredFixtures(config)),
  };
}

/** Sans preset : des cases tirées au hasard à chaque partie. */
function scatteredFixtures(config: LobbyConfig): FixtureSetup {
  return {
    spawns: { place: SPAWN_PLACEMENT },
    sacredTrees: {
      count: config.sacredTreeCount,
      place: SACRED_TREE_PLACEMENT,
    },
  };
}
