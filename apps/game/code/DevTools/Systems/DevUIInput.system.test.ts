import { describe, expect, it } from "vitest";
import {
  CardCommandQueue,
  CardCommandQueueResource,
} from "../../Cards/Resources/CardCommandQueue.resource";
import {
  CardRulesResource,
  createCardRules,
} from "../../Cards/Resources/CardRules.resource";
import { DevSettingsResource } from "../../Core/Contracts/DevSettings.contract";
import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import { registerCoreFeature, type CoreFeatureConfig } from "../../Core/main";
import { FakePlatform } from "../../Core/Runtime/FakePlatform";
import { GameRuntime } from "../../Core/Runtime/GameRuntime";
import { SimulationSpeedResource } from "../../Core/Runtime/RuntimeResources";
import { registerSeasonFeature } from "../../Season/main";
import {
  registerWeatherFeature,
  WeatherOverrideResource,
} from "../../Weather/main";
import { DevUiEvents } from "../Resources/DevUiEvents.resource";
import {
  DevUIMetrics,
  DevUIMetricsResource,
} from "../Resources/DevUIMetrics.resource";
import { DevUIViewDataResource } from "../Resources/DevUIViewData.resource";
import {
  MAX_OVERRIDE_DEGREES,
  MAX_OVERRIDE_WIND_STRENGTH,
  MIN_OVERRIDE_DEGREES,
  MIN_OVERRIDE_WIND_STRENGTH,
} from "../Types/DevUI.type";
import { DevUIExtractionSystem, extractDevUI } from "./DevUIExtraction.system";
import { DevUIInputSystem } from "./DevUIInput.system";

const SPEED = { minSpeed: 0, maxSpeed: 20, initialSpeed: 1 };
const MID_WIND = (MIN_OVERRIDE_WIND_STRENGTH + MAX_OVERRIDE_WIND_STRENGTH) / 2;

/** Le panneau sans Pixi : entrées et extraction, face aux vrais propriétaires. */
function setup(config: CoreFeatureConfig = {}) {
  const runtime = new GameRuntime();
  registerCoreFeature(runtime, new FakePlatform(), {
    simulation: SPEED,
    ...config,
  });
  registerSeasonFeature(runtime);
  registerWeatherFeature(runtime);
  const world = runtime.world;
  const cardCommands = new CardCommandQueue();
  const cardRules = createCardRules();
  const metrics = new DevUIMetrics();
  const events = DevUiEvents.install(world);
  runtime
    .addResource(CardCommandQueueResource, cardCommands)
    .addResource(CardRulesResource, cardRules)
    .addResource(DevUIMetricsResource, metrics)
    .addResource(DevUIViewDataResource, extractDevUI(world, metrics))
    .addSystem(new DevUIInputSystem())
    .addSystem(new DevUIExtractionSystem());
  return {
    runtime,
    cardCommands,
    cardRules,
    events,
    settings: world.resources.get(DevSettingsResource),
    speed: world.resources.get(SimulationSpeedResource),
    override: () => world.resources.get(WeatherOverrideResource).value,
    weather: () => world.resources.get(WeatherSnapshotResource),
    view: () => world.resources.get(DevUIViewDataResource),
  };
}

describe("DevUIInputSystem", () => {
  it("changes nothing without any intent", () => {
    const { cardCommands, override, runtime, settings, speed } = setup();
    const before = { ...settings };

    runtime.tick(16);

    expect(settings).toEqual(before);
    expect(speed.stepsPerSecond).toBe(SPEED.initialSpeed);
    expect(override()).toBeNull();
    expect(cardCommands.drain()).toEqual([]);
  });

  it("asks Core for a speed inside the simulation bounds", () => {
    const { events, runtime, speed, view } = setup();

    events.emit("speed:change", { normalized: 0.5 });
    runtime.tick(16);
    expect(speed.stepsPerSecond).toBe((SPEED.minSpeed + SPEED.maxSpeed) / 2);
    expect(view().speed).toEqual({
      value: speed.stepsPerSecond,
      normalized: 0.5,
    });

    events.emit("speed:change", { normalized: 7 });
    runtime.tick(16);
    expect(speed.stepsPerSecond).toBe(SPEED.maxSpeed);

    events.emit("speed:change", { normalized: 0 });
    runtime.tick(16);
    expect(speed.stepsPerSecond).toBe(SPEED.minSpeed);
  });

  it("writes the display toggles it owns into the dev settings", () => {
    const { events, runtime, settings, view } = setup();

    events.emit("reproductibility-map:toggle", { enabled: true });
    events.emit("seed-range-map:toggle", { enabled: true });
    events.emit("team-colors:toggle", { enabled: true });
    runtime.tick(16);

    expect(settings).toMatchObject({
      reproductibilityMapEnabled: true,
      seedRangeMapEnabled: true,
      teamColorsEnabled: true,
    });
    expect(view()).toMatchObject({
      reproductibilityMapEnabled: true,
      seedRangeMapEnabled: true,
      teamColorsEnabled: true,
    });

    events.emit("team-colors:toggle", { enabled: false });
    runtime.tick(16);
    expect(settings.teamColorsEnabled).toBe(false);
    expect(settings.seedRangeMapEnabled).toBe(true);
    expect(view().teamColorsEnabled).toBe(false);
  });

  it("shows a setting that starts enabled as checked", () => {
    const { runtime, view } = setup({
      devSettings: { teamColorsEnabled: true, seedRangeMapEnabled: true },
    });

    // Dès l'enregistrement, avant la première frame.
    expect(view()).toMatchObject({
      teamColorsEnabled: true,
      seedRangeMapEnabled: true,
      reproductibilityMapEnabled: false,
    });

    runtime.tick(16);
    expect(view().teamColorsEnabled).toBe(true);
  });

  it("asks Cards to change the cost rule instead of writing it", () => {
    const { cardCommands, cardRules, events, runtime, view } = setup();

    events.emit("card-stamina-cost:toggle", { disabled: true });
    runtime.tick(16);

    expect(cardRules.staminaCostsDisabled).toBe(false);
    // La case suit la règle de Cards, pas le clic.
    expect(view().cardStaminaCostsDisabled).toBe(false);
    expect(cardCommands.drain()).toEqual([
      { kind: "set-rules", rules: { staminaCostsDisabled: true } },
    ]);

    cardRules.staminaCostsDisabled = true;
    runtime.tick(16);
    expect(view().cardStaminaCostsDisabled).toBe(true);
  });

  it("asks Weather for an override with denormalized slider values", () => {
    const { events, override, runtime, view, weather } = setup();

    events.emit("weather-override:toggle", { enabled: true });
    events.emit("weather-override:wind-change", { windStrength: 0.5 });
    events.emit("weather-override:degrees-change", { degrees: 1 });
    runtime.tick(16);

    expect(override()).toEqual({
      enabled: true,
      windStrength: MID_WIND,
      degrees: MAX_OVERRIDE_DEGREES,
    });
    expect(weather()).toMatchObject({
      windStrength: MID_WIND,
      degrees: MAX_OVERRIDE_DEGREES,
    });
    expect(view()).toMatchObject({
      weatherOverrideEnabled: true,
      windStrength: { value: MID_WIND, normalized: 0.5 },
      degrees: { value: MAX_OVERRIDE_DEGREES, normalized: 1 },
    });
  });

  it("switches the override on from the weather of the moment", () => {
    const { events, override, runtime, weather } = setup();
    const live = weather();

    events.emit("weather-override:toggle", { enabled: true });
    runtime.tick(16);

    expect(override()).toEqual({
      enabled: true,
      windStrength: live.windStrength,
      degrees: live.degrees,
    });
  });

  it("keeps the override values when it is switched off", () => {
    const { events, override, runtime, view, weather } = setup();
    const live = weather();
    events.emit("weather-override:toggle", { enabled: true });
    events.emit("weather-override:degrees-change", { degrees: 0 });
    runtime.tick(16);
    const applied = override();

    // Sans nouvelle intention, rien n'est redemandé à Weather.
    runtime.tick(16);
    expect(override()).toBe(applied);

    events.emit("weather-override:toggle", { enabled: false });
    runtime.tick(16);
    expect(override()).toEqual({
      enabled: false,
      windStrength: live.windStrength,
      degrees: MIN_OVERRIDE_DEGREES,
    });
    // Les curseurs reviennent sur la météo saisonnière.
    expect(weather().degrees).toBe(live.degrees);
    expect(view()).toMatchObject({
      weatherOverrideEnabled: false,
      degrees: { value: live.degrees },
    });
  });
});
