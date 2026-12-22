import type {
  WeatherOverride,
  WeatherRange,
  WeatherTransition,
  WeatherValues,
} from "@/shared/contracts/Weather";

export interface WeatherVariationConfig {
  readonly intervalInCycles: number;
  readonly seed: number;
}

export interface WeatherConfig {
  readonly wind: WeatherVariationConfig;
  readonly degrees: WeatherVariationConfig;
}

export const DEFAULT_WEATHER_CONFIG: WeatherConfig = Object.freeze({
  wind: Object.freeze({ intervalInCycles: 23, seed: 0x51f15e }),
  degrees: Object.freeze({ intervalInCycles: 61, seed: 0x7e4a11 }),
});

/** Météo saisonnière d'un cycle : fonction pure de la transition. */
export function computeSeasonalWeather(
  transition: Readonly<WeatherTransition>,
  config: WeatherConfig = DEFAULT_WEATHER_CONFIG,
): WeatherValues {
  validateTransition(transition);
  const windRange = interpolateRange(
    transition.currentSeason.windStrengthRange,
    transition.nextSeason.windStrengthRange,
    transition.progress,
  );
  const degreeRange = interpolateRange(
    transition.currentSeason.degreeRange,
    transition.nextSeason.degreeRange,
    transition.progress,
  );

  return {
    windStrength: sampleRange(
      windRange,
      smoothVariation(
        transition.currentCycle,
        config.wind.intervalInCycles,
        config.wind.seed,
      ),
    ),
    degrees: sampleRange(
      degreeRange,
      smoothVariation(
        transition.currentCycle,
        config.degrees.intervalInCycles,
        config.degrees.seed,
      ),
    ),
  };
}

export function interpolateRange(
  current: WeatherRange,
  next: WeatherRange,
  progress: number,
): WeatherRange {
  return [
    lerp(current[0], next[0], progress),
    lerp(current[1], next[1], progress),
  ];
}

export function sampleRange(
  range: WeatherRange,
  normalizedValue: number,
): number {
  return lerp(range[0], range[1], normalizedValue);
}

/**
 * Produit une variation continue entre des cibles pseudo-aléatoires.
 * Le cycle 0 part du milieu de la plage pour une initialisation prévisible.
 */
export function smoothVariation(
  cycle: number,
  interval: number,
  seed: number,
): number {
  const targetIndex = Math.floor(cycle / interval);
  const progress = (cycle % interval) / interval;
  const easedProgress = progress * progress * (3 - 2 * progress);

  return lerp(
    variationTarget(targetIndex, seed),
    variationTarget(targetIndex + 1, seed),
    easedProgress,
  );
}

export function variationTarget(index: number, seed: number): number {
  if (index === 0) {
    return 0.5;
  }

  let value = (index + seed) | 0;
  value = Math.imul(value ^ (value >>> 16), 0x21f0aaad);
  value = Math.imul(value ^ (value >>> 15), 0x735a2d97);
  value ^= value >>> 15;

  return (value >>> 0) / 0xffffffff;
}

/** Un override reçu d'un autre acteur n'est appliqué que s'il est complet. */
export function isValidWeatherOverride(
  override: Readonly<WeatherOverride>,
): boolean {
  return (
    typeof override.enabled === "boolean" &&
    Number.isFinite(override.windStrength) &&
    Number.isFinite(override.degrees)
  );
}

function lerp(start: number, end: number, progress: number): number {
  return start + (end - start) * progress;
}

function validateTransition(transition: Readonly<WeatherTransition>): void {
  if (
    !Number.isSafeInteger(transition.currentCycle) ||
    transition.currentCycle < 0
  ) {
    throw new RangeError("currentCycle must be a non-negative safe integer");
  }

  validateRange(
    transition.currentSeason.windStrengthRange,
    "currentSeason.windStrengthRange",
  );
  validateRange(
    transition.currentSeason.degreeRange,
    "currentSeason.degreeRange",
  );
  validateRange(
    transition.nextSeason.windStrengthRange,
    "nextSeason.windStrengthRange",
  );
  validateRange(transition.nextSeason.degreeRange, "nextSeason.degreeRange");

  if (
    !Number.isFinite(transition.progress) ||
    transition.progress < 0 ||
    transition.progress > 1
  ) {
    throw new RangeError("progress must be between 0 and 1");
  }
}

function validateRange(range: WeatherRange, label: string): void {
  if (
    !Number.isFinite(range[0]) ||
    !Number.isFinite(range[1]) ||
    range[0] > range[1]
  ) {
    throw new RangeError(`${label} must contain two finite ordered values`);
  }
}
