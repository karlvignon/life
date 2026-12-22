import { describe, expect, it } from "vitest";
import { WeatherSnapshotResource } from "../Core/Contracts/Weather.contract";
import {
  createSimulationStep,
  SimulationStepResource,
} from "../Core/Contracts/Simulation.contract";
import { SeasonStateResource } from "../Core/Contracts/Season.contract";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import { registerSeasonFeature } from "../Season/main";
import type { WeatherOverride } from "@/shared/contracts/Weather";
import {
  computeSeasonalWeather,
  registerWeatherFeature,
  WeatherOverrideResource,
  WeatherUiEvents,
} from "./main";
import { SeasonalWeatherResource } from "./Resources/Weather.resource";

const SEASON_DURATION = 5;

function setup() {
  const runtime = new GameRuntime().addResource(
    SimulationStepResource,
    createSimulationStep(),
  );
  registerSeasonFeature(runtime, { seasonDurationInCycles: SEASON_DURATION });
  registerWeatherFeature(runtime);
  const world = runtime.world;
  return {
    runtime,
    world,
    /** Demande d'override, comme l'émet le panneau de debug. */
    requestOverride(override: WeatherOverride | null): void {
      const intents = WeatherUiEvents.of(world);
      // Sans Core, rien ne vide la file : une demande remplace la précédente.
      intents.clear();
      intents.emit("weather:override", { override });
    },
    override: () => world.resources.get(WeatherOverrideResource).value,
    weather: () => world.resources.get(WeatherSnapshotResource),
    seasonalValues: () =>
      computeSeasonalWeather(
        world.resources.get(SeasonStateResource).transition,
      ),
    runCycle(cycle: number): void {
      world.resources.get(SimulationStepResource).cycle = cycle;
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
    const { requestOverride, runCycle, weather, world } = setup();
    requestOverride({ enabled: true, windStrength: 3, degrees: -8 });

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
    const { requestOverride, runCycle, runtime, seasonalValues, weather } =
      setup();
    requestOverride({ enabled: true, windStrength: 3, degrees: -8 });
    runCycle(7);

    requestOverride({ enabled: false, windStrength: 3, degrees: -8 });
    runtime.tick(0);
    expect(weather()).toEqual({
      cycle: 7,
      season: "Summer",
      ...seasonalValues(),
    });

    requestOverride(null);
    runCycle(8);
    expect(weather()).toMatchObject({ cycle: 8, ...seasonalValues() });
  });

  it("keeps the override it owns out of the caller's reach", () => {
    const { override, requestOverride, runtime } = setup();
    const requested = { enabled: true, windStrength: 3, degrees: -8 };
    requestOverride(requested);
    runtime.tick(0);

    expect(override()).toEqual(requested);
    expect(override()).not.toBe(requested);
    expect(Object.isFrozen(override())).toBe(true);
  });

  it("refuses a non-finite override and keeps the previous one", () => {
    const { override, requestOverride, runtime, seasonalValues, weather } =
      setup();
    requestOverride({ enabled: true, windStrength: Number.NaN, degrees: 0 });
    runtime.tick(0);
    expect(override()).toBeNull();
    expect(weather()).toMatchObject(seasonalValues());

    const accepted = { enabled: true, windStrength: 3, degrees: -8 };
    requestOverride(accepted);
    runtime.tick(0);
    requestOverride({ enabled: true, windStrength: 9, degrees: Infinity });
    runtime.tick(0);
    expect(override()).toEqual(accepted);
    expect(weather()).toMatchObject({ windStrength: 3, degrees: -8 });
  });

  it("fails with a clear message when Season is not registered", () => {
    const runtime = new GameRuntime().addResource(
      SimulationStepResource,
      createSimulationStep(),
    );
    expect(() => registerWeatherFeature(runtime)).toThrow(
      "registerWeatherFeature requires the Season feature",
    );
  });
});
