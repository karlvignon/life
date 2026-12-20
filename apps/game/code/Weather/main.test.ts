import { describe, expect, it } from "vitest";
import {
  SimulationCycleResource,
  WeatherSnapshotResource,
} from "../Core/Contracts/Cell.contract";
import { SeasonStateResource } from "../Core/Contracts/Season.contract";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  createDevSettings,
  DevSettingsResource,
} from "../Core/Runtime/RuntimeResources";
import { registerSeasonFeature } from "../Season/main";
import {
  computeSeasonalWeather,
  registerWeatherFeature,
  SeasonalWeatherResource,
} from "./main";

const SEASON_DURATION = 5;

function setup() {
  const runtime = new GameRuntime()
    .addResource(SimulationCycleResource, { current: 0 })
    .addResource(DevSettingsResource, createDevSettings());
  registerSeasonFeature(runtime, { seasonDurationInCycles: SEASON_DURATION });
  registerWeatherFeature(runtime);
  const world = runtime.world;
  return {
    runtime,
    world,
    settings: world.resources.get(DevSettingsResource),
    weather: () => world.resources.get(WeatherSnapshotResource),
    seasonalValues: () =>
      computeSeasonalWeather(
        world.resources.get(SeasonStateResource).transition,
      ),
    runCycle(cycle: number): void {
      world.resources.get(SimulationCycleResource).current = cycle;
      runtime.tick(0);
    },
  };
}

describe("registerWeatherFeature", () => {
  it("publishes the midpoint of spring before the first cycle", () => {
    const { weather } = setup();
    expect(weather()).toEqual({
      cycle: 0,
      season: "Spring",
      windStrength: 17.5,
      degrees: 14,
    });
    expect(Object.isFrozen(weather())).toBe(true);
  });

  it("follows the season of the current cycle", () => {
    const { runCycle, seasonalValues, weather } = setup();

    runCycle(SEASON_DURATION + 2);

    expect(weather()).toEqual({
      cycle: SEASON_DURATION + 2,
      season: "Summer",
      ...seasonalValues(),
    });
  });

  it("replaces the snapshot only when the weather changes", () => {
    const { runCycle, runtime, weather } = setup();
    runCycle(1);
    const published = weather();

    runtime.tick(16);
    runtime.tick(16);
    expect(weather()).toBe(published);

    runCycle(2);
    expect(weather()).not.toBe(published);
  });

  it("is deterministic for a given cycle, whatever the path to reach it", () => {
    const direct = setup();
    direct.runCycle(12);

    const stepped = setup();
    for (let cycle = 1; cycle <= 12; cycle++) stepped.runCycle(cycle);

    expect(stepped.weather()).toEqual(direct.weather());
  });

  it("keeps override values while cycles and seasons keep moving", () => {
    const { runCycle, settings, weather, world } = setup();
    settings.weatherOverride = { enabled: true, windStrength: 3, degrees: -8 };

    runCycle(1);
    expect(weather()).toEqual({
      cycle: 1,
      season: "Spring",
      windStrength: 3,
      degrees: -8,
    });

    runCycle(SEASON_DURATION);
    expect(weather()).toEqual({
      cycle: SEASON_DURATION,
      season: "Summer",
      windStrength: 3,
      degrees: -8,
    });
    // La météo saisonnière continue d'être calculée sous l'override.
    expect(world.resources.get(SeasonalWeatherResource).cycle).toBe(
      SEASON_DURATION,
    );
  });

  it("resumes seasonal weather as soon as the override is disabled", () => {
    const { runCycle, runtime, seasonalValues, settings, weather } = setup();
    settings.weatherOverride = { enabled: true, windStrength: 3, degrees: -8 };
    runCycle(7);

    settings.weatherOverride = { enabled: false, windStrength: 3, degrees: -8 };
    runtime.tick(0);
    expect(weather()).toEqual({
      cycle: 7,
      season: "Summer",
      ...seasonalValues(),
    });

    settings.weatherOverride = null;
    runCycle(8);
    expect(weather()).toMatchObject({ cycle: 8, ...seasonalValues() });
  });

  it("refuses to publish a non-finite override", () => {
    const { runtime, settings } = setup();
    settings.weatherOverride = {
      enabled: true,
      windStrength: Number.NaN,
      degrees: 0,
    };
    expect(() => runtime.tick(0)).toThrow(
      "weather override values must be finite",
    );
  });
});
