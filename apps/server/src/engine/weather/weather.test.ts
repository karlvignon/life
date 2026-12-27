import { describe, expect, it } from "vitest";
import type {
  SeasonWeatherSnapshot,
  WeatherTransition,
} from "@/shared/content/weather";
import { SetWeatherOverrideDto } from "@/shared/contracts/messages/setWeatherOverride.message";
import {
  computeSeasonalWeather,
  interpolateRange,
  sampleRange,
  smoothVariation,
  variationTarget,
  type WeatherConfig,
} from "./weather";

const SPRING: SeasonWeatherSnapshot = {
  name: "Spring",
  windStrengthRange: [10, 20],
  degreeRange: [0, 10],
};
const SUMMER: SeasonWeatherSnapshot = {
  name: "Summer",
  windStrengthRange: [0, 10],
  degreeRange: [20, 40],
};
const CONFIG: WeatherConfig = {
  wind: { intervalInCycles: 4, seed: 11 },
  degrees: { intervalInCycles: 10, seed: 23 },
};

function transition(
  currentCycle: number,
  progress = 0,
  overrides: Partial<WeatherTransition> = {},
): WeatherTransition {
  return {
    currentCycle,
    currentSeason: SPRING,
    nextSeason: SUMMER,
    progress,
    ...overrides,
  };
}

describe("computeSeasonalWeather", () => {
  it("starts at the midpoint of the current season ranges", () => {
    expect(computeSeasonalWeather(transition(0), CONFIG)).toEqual({
      windStrength: 15,
      degrees: 5,
    });
  });

  it("is a pure function of the transition", () => {
    const first = computeSeasonalWeather(transition(137, 0.37), CONFIG);
    const second = computeSeasonalWeather(transition(137, 0.37), CONFIG);
    expect(second).toEqual(first);
  });

  it("stays inside the range interpolated between both seasons", () => {
    for (let cycle = 0; cycle < 200; cycle++) {
      const progress = (cycle % 50) / 50;
      const { windStrength, degrees } = computeSeasonalWeather(
        transition(cycle, progress),
        CONFIG,
      );
      const [windMin, windMax] = interpolateRange(
        SPRING.windStrengthRange,
        SUMMER.windStrengthRange,
        progress,
      );
      const [degreeMin, degreeMax] = interpolateRange(
        SPRING.degreeRange,
        SUMMER.degreeRange,
        progress,
      );
      expect(windStrength).toBeGreaterThanOrEqual(windMin);
      expect(windStrength).toBeLessThanOrEqual(windMax);
      expect(degrees).toBeGreaterThanOrEqual(degreeMin);
      expect(degrees).toBeLessThanOrEqual(degreeMax);
    }
  });

  it("varies wind and temperature independently over time", () => {
    const samples = Array.from({ length: 40 }, (_, cycle) =>
      computeSeasonalWeather(transition(cycle), CONFIG),
    );
    expect(new Set(samples.map(({ windStrength }) => windStrength)).size).toBe(
      samples.length,
    );
    expect(new Set(samples.map(({ degrees }) => degrees)).size).toBeGreaterThan(
      30,
    );
  });

  it.each<[string, WeatherTransition, string]>([
    [
      "a negative cycle",
      transition(-1),
      "currentCycle must be a non-negative safe integer",
    ],
    [
      "a fractional cycle",
      transition(1.5),
      "currentCycle must be a non-negative safe integer",
    ],
    ["a progress above 1", transition(0, 1.2), "progress must be between"],
    [
      "an inverted range",
      transition(0, 0, {
        currentSeason: { ...SPRING, degreeRange: [10, 0] },
      }),
      "currentSeason.degreeRange must contain two finite ordered values",
    ],
    [
      "a non-finite range",
      transition(0, 0, {
        nextSeason: { ...SUMMER, windStrengthRange: [0, Number.NaN] },
      }),
      "nextSeason.windStrengthRange must contain two finite ordered values",
    ],
  ])("rejects %s", (_label, invalid, message) => {
    expect(() => computeSeasonalWeather(invalid, CONFIG)).toThrow(message);
  });
});

describe("weather variation helpers", () => {
  it("interpolates and samples ranges linearly", () => {
    expect(interpolateRange([0, 10], [10, 30], 0.5)).toEqual([5, 20]);
    expect(sampleRange([10, 20], 0)).toBe(10);
    expect(sampleRange([10, 20], 0.25)).toBe(12.5);
    expect(sampleRange([10, 20], 1)).toBe(20);
  });

  it("draws deterministic targets in [0, 1], anchored at 0.5 for index 0", () => {
    expect(variationTarget(0, 99)).toBe(0.5);
    for (let index = 1; index < 100; index++) {
      const target = variationTarget(index, 7);
      expect(target).toBe(variationTarget(index, 7));
      expect(target).toBeGreaterThanOrEqual(0);
      expect(target).toBeLessThanOrEqual(1);
    }
    expect(variationTarget(3, 7)).not.toBe(variationTarget(3, 8));
  });

  it("moves continuously from one target to the next", () => {
    expect(smoothVariation(0, 10, 5)).toBe(0.5);
    expect(smoothVariation(10, 10, 5)).toBe(variationTarget(1, 5));
    expect(smoothVariation(20, 10, 5)).toBe(variationTarget(2, 5));

    const largestTargetGap = Math.max(
      ...Array.from({ length: 30 }, (_, index) =>
        Math.abs(variationTarget(index + 1, 5) - variationTarget(index, 5)),
      ),
    );
    for (let cycle = 0; cycle < 300; cycle++) {
      const step = Math.abs(
        smoothVariation(cycle + 1, 10, 5) - smoothVariation(cycle, 10, 5),
      );
      // Un pas de 1/10 d'intervalle avec lissage smoothstep : pente max 1,5.
      expect(step).toBeLessThanOrEqual((largestTargetGap * 1.5) / 10 + 1e-12);
    }
  });

  it("accepts only complete, finite overrides", () => {
    // Le format d'un override se vérifie désormais à l'entrée du serveur :
    // le moteur ne reçoit qu'une commande déjà validée par ce contrat.
    const accepts = (override: unknown): boolean =>
      SetWeatherOverrideDto.safeParse({ commandId: "c1", override }).success;
    const valid = { enabled: true, windStrength: 0, degrees: -5 };

    expect(accepts(valid)).toBe(true);
    expect(accepts({ ...valid, windStrength: Number.NaN })).toBe(false);
    expect(accepts({ ...valid, degrees: Infinity })).toBe(false);
    expect(accepts({ ...valid, enabled: "yes" })).toBe(false);
  });
});
