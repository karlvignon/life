import type {
  SeasonWeatherSnapshot,
  WeatherRange,
  WeatherTransition,
} from "@/shared/contracts/Weather";
import { defineResource } from "../../Core/ECS/ComponentType";
import {
  DEFAULT_SEASON_DURATION_IN_CYCLES,
  DEFAULT_SEASONS,
} from "../constants";

function assertValidCycle(cycle: number): void {
  if (!Number.isSafeInteger(cycle) || cycle < 0) {
    throw new RangeError("current cycle must be a non-negative safe integer");
  }
}

/** Calendrier immuable : toute lecture est une fonction pure du cycle. */
export class SeasonCalendar {
  private readonly seasons: ReadonlyArray<SeasonWeatherSnapshot>;

  constructor(
    seasons: ReadonlyArray<SeasonWeatherSnapshot> = DEFAULT_SEASONS,
    private readonly seasonDurationInCycles = DEFAULT_SEASON_DURATION_IN_CYCLES,
  ) {
    if (seasons.length === 0) {
      throw new RangeError("SeasonCalendar requires at least one season");
    }

    if (
      !Number.isInteger(seasonDurationInCycles) ||
      seasonDurationInCycles <= 0
    ) {
      throw new RangeError("seasonDurationInCycles must be a positive integer");
    }

    this.seasons = Object.freeze(seasons.map(createSeasonSnapshot));
  }

  getCurrentSeason(cycle: number): SeasonWeatherSnapshot {
    assertValidCycle(cycle);
    return this.seasons[this.getCurrentSeasonIndex(cycle)];
  }

  transitionAt(cycle: number): Readonly<WeatherTransition> {
    assertValidCycle(cycle);
    return Object.freeze({
      currentCycle: cycle,
      currentSeason: this.getCurrentSeason(cycle),
      nextSeason: this.getNextSeason(cycle),
      progress: this.getTransitionProgress(cycle),
    });
  }

  getNextSeason(cycle: number): SeasonWeatherSnapshot {
    assertValidCycle(cycle);
    const nextSeasonIndex =
      (this.getCurrentSeasonIndex(cycle) + 1) % this.seasons.length;

    return this.seasons[nextSeasonIndex];
  }

  getSeasons(): ReadonlyArray<SeasonWeatherSnapshot> {
    return this.seasons;
  }

  getSeasonDurationInCycles(): number {
    return this.seasonDurationInCycles;
  }

  getCycleInCurrentSeason(cycle: number): number {
    assertValidCycle(cycle);
    return cycle % this.seasonDurationInCycles;
  }

  getTransitionProgress(cycle: number): number {
    return this.getCycleInCurrentSeason(cycle) / this.seasonDurationInCycles;
  }

  private getCurrentSeasonIndex(cycle: number): number {
    return (
      Math.floor(cycle / this.seasonDurationInCycles) % this.seasons.length
    );
  }
}

function createSeasonSnapshot(
  season: SeasonWeatherSnapshot,
): SeasonWeatherSnapshot {
  return Object.freeze({
    name: season.name,
    windStrengthRange: validateRange(
      season.windStrengthRange,
      "windStrengthRange",
    ),
    degreeRange: validateRange(season.degreeRange, "degreeRange"),
  });
}

function validateRange(range: WeatherRange, label: string): WeatherRange {
  const [min, max] = range;

  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
    throw new RangeError(`${label} must contain two finite ordered values`);
  }

  return Object.freeze([min, max]);
}

export const SeasonCalendarResource =
  defineResource<SeasonCalendar>("season.calendar");
