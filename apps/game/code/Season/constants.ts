import type { SeasonWeatherSnapshot } from "@/shared/contracts/Weather";

export interface SeasonConfig {
  seasonDurationInCycles?: number;
  seasons?: ReadonlyArray<SeasonWeatherSnapshot>;
}

export const DEFAULT_SEASON_DURATION_IN_CYCLES = 1000;

export const DEFAULT_SEASONS: ReadonlyArray<SeasonWeatherSnapshot> =
  Object.freeze([
    {
      name: "Spring",
      windStrenghRange: [5, 30],
      degreeRange: [8, 20],
    },
    {
      name: "Summer",
      windStrenghRange: [0, 20],
      degreeRange: [20, 35],
    },
    {
      name: "Autumn",
      windStrenghRange: [10, 40],
      degreeRange: [5, 18],
    },
    {
      name: "Winter",
      windStrenghRange: [15, 50],
      degreeRange: [-10, 8],
    },
  ]);
