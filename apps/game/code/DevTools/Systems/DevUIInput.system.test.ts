import { describe, expect, it } from "vitest";
import { registerCoreFeature } from "../../Core/main";
import { FakePlatform } from "../../Core/Runtime/FakePlatform";
import { GameRuntime } from "../../Core/Runtime/GameRuntime";
import {
  DevSettingsResource,
  SimulationSpeedResource,
  uiEvents,
} from "../../Core/Runtime/RuntimeResources";
import {
  DevUIState,
  DevUIStateResource,
} from "../Resources/DevUIState.resource";
import type { DevUIEventMap } from "../Types/DevUI.type";
import { DevUIInputSystem } from "./DevUIInput.system";

function setup() {
  const runtime = new GameRuntime();
  registerCoreFeature(runtime, new FakePlatform(), {
    simulation: { minSpeed: 0, maxSpeed: 20, initialSpeed: 1 },
  });
  const state = new DevUIState();
  state.syncSpeed({ speed: 1, minSpeed: 0, maxSpeed: 20 });
  runtime
    .addResource(DevUIStateResource, state)
    .addSystem(new DevUIInputSystem());
  const world = runtime.world;
  return {
    runtime,
    state,
    events: uiEvents<DevUIEventMap>(world),
    settings: world.resources.get(DevSettingsResource),
    speed: world.resources.get(SimulationSpeedResource),
  };
}

describe("DevUIInputSystem", () => {
  it("changes nothing without any intent", () => {
    const { runtime, settings, speed } = setup();
    const before = { ...settings };

    runtime.tick(16);

    expect(settings).toEqual(before);
    expect(speed.stepsPerSecond).toBe(1);
  });

  it("maps the speed slider onto the simulation speed bounds", () => {
    const { events, runtime, speed, state } = setup();

    events.emit("speed:change", { normalized: 0.5 });
    runtime.tick(16);
    expect(speed.stepsPerSecond).toBe(10);
    expect(state.getSpeed()).toBe(10);

    events.emit("speed:change", { normalized: 7 });
    runtime.tick(16);
    expect(speed.stepsPerSecond).toBe(20);

    events.emit("speed:change", { normalized: 0 });
    runtime.tick(16);
    expect(speed.stepsPerSecond).toBe(0);
  });

  it("writes each toggle into the shared dev settings", () => {
    const { events, runtime, settings, state } = setup();

    events.emit("card-stamina-cost:toggle", { disabled: true });
    events.emit("reproductibility-map:toggle", { enabled: true });
    events.emit("seed-range-map:toggle", { enabled: true });
    events.emit("team-colors:toggle", { enabled: true });
    runtime.tick(16);

    expect(settings).toMatchObject({
      cardStaminaCostsDisabled: true,
      reproductibilityMapEnabled: true,
      seedRangeMapEnabled: true,
      teamColorsEnabled: true,
      weatherOverride: null,
    });
    expect(state.areCardStaminaCostsDisabled()).toBe(true);
    expect(state.areTeamColorsEnabled()).toBe(true);

    events.emit("team-colors:toggle", { enabled: false });
    runtime.tick(16);
    expect(settings.teamColorsEnabled).toBe(false);
    expect(settings.seedRangeMapEnabled).toBe(true);
  });

  it("publishes the weather override with denormalized slider values", () => {
    const { events, runtime, settings } = setup();

    events.emit("weather-override:toggle", { enabled: true });
    events.emit("weather-override:wind-change", { windStrength: 0.5 });
    events.emit("weather-override:degrees-change", { degrees: 1 });
    runtime.tick(16);

    expect(settings.weatherOverride).toEqual({
      enabled: true,
      windStrength: 25,
      degrees: 50,
    });
    expect(Object.isFrozen(settings.weatherOverride)).toBe(true);
  });

  it("keeps the slider values when the override is switched off", () => {
    const { events, runtime, settings } = setup();
    events.emit("weather-override:toggle", { enabled: true });
    events.emit("weather-override:degrees-change", { degrees: 0 });
    runtime.tick(16);
    const published = settings.weatherOverride;

    runtime.tick(16);
    expect(settings.weatherOverride).toBe(published);

    events.emit("weather-override:toggle", { enabled: false });
    runtime.tick(16);
    expect(settings.weatherOverride).toEqual({
      enabled: false,
      windStrength: 0,
      degrees: -20,
    });
  });
});
