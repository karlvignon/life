import type { CellBehaviorDefinition } from "@/shared/content/behaviors";
import type { BirthShapeAssignments } from "@/shared/content/birthShapes";
import type { CardId } from "@/shared/content/cards/Card.type";
import type { GrowthCyclesByFamily } from "@/shared/content/growth";
import type { GridKind } from "@/shared/content/map/grid";
import {
  DEFAULT_GRID_HEIGHT,
  DEFAULT_GRID_KIND,
  DEFAULT_GRID_WIDTH,
  type MapGridConfig,
} from "@/shared/content/map/mapGrid";
import {
  createPlayerBalance,
  type PlayerBalanceConfig,
} from "@/shared/content/playerBalance";
import type { PlantsBalanceConfig } from "@/shared/content/plantsBalance";
import {
  createTeams,
  DEFAULT_ROSTER_SHAPE,
  type RosterShape,
  type TeamConfig,
} from "@/shared/content/roster";
import type { SeasonConfig } from "@/shared/content/seasons";
import type { SimulationSpeedConfig } from "@/shared/content/simulationSpeed";
import type { CardRules } from "./cards/cards";
import { resolveSpeedBounds, type SpeedBounds } from "./clock/clock";
import type { VictoryRules } from "./objectives/objectives";
import { resolveSeasonRules, type SeasonRules } from "./season/season";
import { DEFAULT_WEATHER_CONFIG, type WeatherConfig } from "./weather/weather";

/**
 * Réglages d'une partie, tels que la room les donne au moteur. Tout est
 * facultatif : une valeur absente prend le défaut de `content/`.
 */
export interface MatchConfig {
  readonly simulation?: SimulationSpeedConfig;
  /** Dimensions de la carte, en cases, et forme de ces cases. */
  readonly map?: MapGridConfig;
  readonly season?: SeasonConfig;
  /** Variation de la météo, graines comprises. */
  readonly weather?: WeatherConfig;
  /** Équilibrage : stamina, formes de naissance, durées de pousse. */
  readonly gameData?: PlayerBalanceConfig & PlantsBalanceConfig;
  /** Nombre d'équipes et de joueurs par équipe ; deux de deux par défaut. */
  readonly roster?: RosterShape;
  /**
   * Main d'un joueur qui entre sans la sienne ; par défaut, les cartes que
   * leur définition marque `inStartingHand`.
   */
  readonly initialHand?: ReadonlyArray<CardId>;
  /** Règles de partie des cartes au lancement ; coûts normaux par défaut. */
  readonly cardRules?: Partial<CardRules>;
  /**
   * Comportements que des cellules peuvent porter, en plus de ceux que les
   * cartes déclarent : pour une variante de jeu, ou un test de règle.
   */
  readonly extraBehaviors?: ReadonlyArray<Readonly<CellBehaviorDefinition>>;
  /**
   * Ce qu'il faut pour gagner. Absent, ou zéro sacred-tree à tenir : la
   * partie n'a pas de vainqueur et ne s'arrête pas.
   */
  readonly victory?: VictoryRules;
}

/**
 * Règles d'une partie, résolues une fois au lancement et immuables ensuite.
 * Donnée seule : le contenu de la partie (catalogues) s'en déduit.
 */
export interface MatchRules {
  readonly speed: SpeedBounds;
  readonly grid: {
    readonly kind: GridKind;
    readonly width: number;
    readonly height: number;
  };
  readonly season: SeasonRules;
  readonly weather: WeatherConfig;
  readonly staminaRecoveryPerCycle: number;
  readonly birthShapes: BirthShapeAssignments;
  readonly growthCycles: GrowthCyclesByFamily;
  readonly teams: ReadonlyArray<TeamConfig>;
  readonly playersPerTeam: number;
  readonly initialHand: ReadonlyArray<CardId> | null;
  readonly extraBehaviors: ReadonlyArray<Readonly<CellBehaviorDefinition>>;
  /** null : la partie n'a pas de vainqueur. */
  readonly victory: VictoryRules | null;
}

export function resolveMatchRules(config: MatchConfig = {}): MatchRules {
  const roster = config.roster ?? DEFAULT_ROSTER_SHAPE;
  const sacredTrees = config.victory?.sacredTrees ?? 0;
  if (!Number.isSafeInteger(sacredTrees) || sacredTrees < 0) {
    throw new RangeError("sacred trees to win must be a non-negative integer");
  }
  if (
    !Number.isSafeInteger(roster.playersPerTeam) ||
    roster.playersPerTeam < 1
  ) {
    throw new RangeError("players per team must be a positive integer");
  }
  return {
    speed: resolveSpeedBounds(config.simulation),
    grid: {
      kind: config.map?.gridKind ?? DEFAULT_GRID_KIND,
      width: config.map?.gridWidth ?? DEFAULT_GRID_WIDTH,
      height: config.map?.gridHeight ?? DEFAULT_GRID_HEIGHT,
    },
    season: resolveSeasonRules(config.season),
    weather: config.weather ?? DEFAULT_WEATHER_CONFIG,
    staminaRecoveryPerCycle: createPlayerBalance({
      staminaRecoveryPerCycle: config.gameData?.staminaRecoveryPerCycle,
    }).staminaRecoveryPerCycle,
    birthShapes: { ...config.gameData?.birthShapes },
    growthCycles: { ...config.gameData?.growthCycles },
    teams: createTeams(roster.teamCount).map((team) => ({ ...team })),
    playersPerTeam: roster.playersPerTeam,
    initialHand: config.initialHand ? [...config.initialHand] : null,
    extraBehaviors: structuredClone(config.extraBehaviors ?? []),
    victory: sacredTrees > 0 ? { sacredTrees } : null,
  };
}
