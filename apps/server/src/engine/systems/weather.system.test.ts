import { describe, expect, it } from "vitest";
import { DEFAULT_SEASONS } from "@/shared/content/seasons";
import type { WeatherOverride, WeatherRange } from "@/shared/content/weather";
import { SetWeatherOverrideDto } from "@/shared/contracts/messages/setWeatherOverride.message";
import {
  BLUE_PLAYER,
  createTestEngine,
  stepOnce,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { Command } from "../types";
import { computeSeasonalWeather } from "../weather/weather";

const SEASON_DURATION = 5;
/** Saisons par défaut, dans l'ordre du calendrier. */
const [FIRST, SECOND] = DEFAULT_SEASONS;

const midpoint = ([min, max]: WeatherRange): number => (min + max) / 2;

function setup() {
  const engine = createTestEngine({
    season: { seasonDurationInCycles: SEASON_DURATION },
  });
  const { state } = engine;
  return {
    engine,
    state,
    weather: () => state.weather.snapshot,
    seasonalValues: () =>
      computeSeasonalWeather(state.season.transition, state.rules.weather),
    /** Ouvre directement ce cycle, sans jouer ceux qui le précèdent. */
    runCycle(cycle: number, commands: ReadonlyArray<Command> = []): void {
      state.clock.cycle = cycle - 1;
      stepOnce(engine, commands);
    },
  };
}

/** Demande d'override, comme l'émet le panneau de debug. */
function overrideCommand(override: WeatherOverride | null): Command {
  return {
    type: "setWeatherOverride",
    playerId: BLUE_PLAYER,
    commandId: "weather",
    override,
  };
}

describe("weatherSystem", () => {
  it("publishes the midpoint of spring before the first cycle", () => {
    const { weather } = setup();
    expect(weather()).toEqual({
      cycle: 0,
      season: FIRST.name,
      windStrength: midpoint(FIRST.windStrengthRange),
      degrees: midpoint(FIRST.degreeRange),
    });
  });

  it("follows the season of the current cycle", () => {
    const { runCycle, seasonalValues, weather } = setup();

    runCycle(SEASON_DURATION + 2);

    expect(weather()).toEqual({
      cycle: SEASON_DURATION + 2,
      season: SECOND.name,
      ...seasonalValues(),
    });
  });

  it("replaces the snapshot only when the weather changes", () => {
    const { engine, weather } = setup();
    stepOnce(engine);
    const published = weather();

    stepWithoutCycle(engine);
    stepWithoutCycle(engine);
    expect(weather()).toBe(published);

    stepOnce(engine);
    expect(weather()).not.toBe(published);
  });

  it("is deterministic for a given cycle, whatever the path to reach it", () => {
    const direct = setup();
    direct.runCycle(12);

    const stepped = setup();
    for (let cycle = 1; cycle <= 12; cycle++) stepOnce(stepped.engine);

    expect(stepped.weather()).toEqual(direct.weather());
  });

  it("keeps override values while cycles and seasons keep moving", () => {
    const { runCycle, state, weather } = setup();

    runCycle(1, [
      overrideCommand({ enabled: true, windStrength: 3, degrees: -8 }),
    ]);
    expect(weather()).toEqual({
      cycle: 1,
      season: FIRST.name,
      windStrength: 3,
      degrees: -8,
    });

    runCycle(SEASON_DURATION);
    expect(weather()).toEqual({
      cycle: SEASON_DURATION,
      season: SECOND.name,
      windStrength: 3,
      degrees: -8,
    });
    // La météo saisonnière continue d'être calculée sous l'override.
    expect(state.weather.seasonal.cycle).toBe(SEASON_DURATION);
  });

  it("resumes seasonal weather as soon as the override is disabled", () => {
    const { engine, runCycle, seasonalValues, weather } = setup();
    runCycle(7, [
      overrideCommand({ enabled: true, windStrength: 3, degrees: -8 }),
    ]);

    stepWithoutCycle(engine, [
      overrideCommand({ enabled: false, windStrength: 3, degrees: -8 }),
    ]);
    expect(weather()).toEqual({
      cycle: 7,
      season: SECOND.name,
      ...seasonalValues(),
    });

    runCycle(8, [overrideCommand(null)]);
    expect(weather()).toMatchObject({ cycle: 8, ...seasonalValues() });
  });

  it("keeps the override it owns out of the caller's reach", () => {
    const { engine, state } = setup();
    const requested = { enabled: true, windStrength: 3, degrees: -8 };
    stepWithoutCycle(engine, [overrideCommand(requested)]);

    expect(state.weather.override).toEqual(requested);
    expect(state.weather.override).not.toBe(requested);
  });

  it("refuses a non-finite override and keeps the previous one", () => {
    const { engine, seasonalValues, state, weather } = setup();
    // Le refus est celui du contrat : une demande qu'il rejette n'atteint
    // jamais le moteur, qui ne revérifie pas le format d'une commande.
    const request = (override: WeatherOverride): void => {
      const parsed = SetWeatherOverrideDto.safeParse({
        commandId: "weather",
        override,
      });
      stepWithoutCycle(
        engine,
        parsed.success ? [overrideCommand(parsed.data.override)] : [],
      );
    };

    request({ enabled: true, windStrength: Number.NaN, degrees: 0 });
    expect(state.weather.override).toBeNull();
    expect(weather()).toMatchObject(seasonalValues());

    const accepted = { enabled: true, windStrength: 3, degrees: -8 };
    request(accepted);
    request({ enabled: true, windStrength: 9, degrees: Infinity });
    expect(state.weather.override).toEqual(accepted);
    expect(weather()).toMatchObject({ windStrength: 3, degrees: -8 });
  });
});
