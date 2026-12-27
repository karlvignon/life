import {
  DEFAULT_SEASON_DURATION_IN_CYCLES,
  DEFAULT_SEASONS,
  type SeasonConfig,
} from "@/shared/content/seasons";
import type {
  SeasonWeatherSnapshot,
  WeatherRange,
  WeatherTransition,
} from "@/shared/content/weather";

/** Position courante dans le calendrier des saisons. */
export interface SeasonState {
  transition: WeatherTransition;
}

/** Calendrier de la partie : toute lecture est une fonction pure du cycle. */
export interface SeasonRules {
  readonly seasons: ReadonlyArray<SeasonWeatherSnapshot>;
  readonly seasonDurationInCycles: number;
}

export function resolveSeasonRules(config: SeasonConfig = {}): SeasonRules {
  const seasons = config.seasons ?? DEFAULT_SEASONS;
  const seasonDurationInCycles =
    config.seasonDurationInCycles ?? DEFAULT_SEASON_DURATION_IN_CYCLES;
  if (seasons.length === 0) {
    throw new RangeError("a season calendar requires at least one season");
  }
  if (
    !Number.isInteger(seasonDurationInCycles) ||
    seasonDurationInCycles <= 0
  ) {
    throw new RangeError("seasonDurationInCycles must be a positive integer");
  }
  return {
    seasons: seasons.map((season) => ({
      name: season.name,
      windStrengthRange: validRange(
        season.windStrengthRange,
        "windStrengthRange",
      ),
      degreeRange: validRange(season.degreeRange, "degreeRange"),
    })),
    seasonDurationInCycles,
  };
}

export function createSeason(rules: SeasonRules): SeasonState {
  return { transition: transitionAt(rules, 0) };
}

/** Saison du cycle, saison suivante et avancement de l'une vers l'autre. */
export function transitionAt(
  { seasons, seasonDurationInCycles }: SeasonRules,
  cycle: number,
): WeatherTransition {
  if (!Number.isSafeInteger(cycle) || cycle < 0) {
    throw new RangeError("current cycle must be a non-negative safe integer");
  }
  const index = Math.floor(cycle / seasonDurationInCycles) % seasons.length;
  return {
    currentCycle: cycle,
    currentSeason: seasons[index]!,
    nextSeason: seasons[(index + 1) % seasons.length]!,
    progress: (cycle % seasonDurationInCycles) / seasonDurationInCycles,
  };
}

function validRange(range: WeatherRange, label: string): WeatherRange {
  const [min, max] = range;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
    throw new RangeError(`${label} must contain two finite ordered values`);
  }
  return [min, max];
}
