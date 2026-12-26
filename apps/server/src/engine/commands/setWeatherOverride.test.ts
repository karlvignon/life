import { describe, expect, it } from "vitest";
import {
  BLUE_PLAYER,
  createTestEngine,
  rejectionOf,
  stepOnce,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { Command } from "../types";

type SetWeatherOverride = Extract<Command, { type: "setWeatherOverride" }>;

function override(value: SetWeatherOverride["override"]): SetWeatherOverride {
  return {
    type: "setWeatherOverride",
    playerId: BLUE_PLAYER,
    commandId: "c1",
    override: value,
  };
}

const STORM = { enabled: true, windStrength: 9, degrees: -40 };

describe("setWeatherOverride", () => {
  it("impose sa météo dès le pas de la commande, sans toucher à celle de la saison", () => {
    const engine = createTestEngine();
    const seasonal = { ...engine.state.weather.seasonal };

    stepWithoutCycle(engine, [override(STORM)]);

    expect(engine.state.weather.override).toEqual(STORM);
    expect(engine.state.weather.snapshot).toMatchObject({
      windStrength: STORM.windStrength,
      degrees: STORM.degrees,
      cycle: seasonal.cycle,
      season: seasonal.season,
    });
    expect(engine.state.weather.seasonal).toEqual(seasonal);
  });

  it("tient d'un cycle à l'autre, puis rend la météo à la saison", () => {
    const engine = createTestEngine();
    stepOnce(engine, [override(STORM)]);
    stepOnce(engine);
    expect(engine.state.weather.snapshot.degrees).toBe(STORM.degrees);

    stepWithoutCycle(engine, [override(null)]);

    const { seasonal, snapshot } = engine.state.weather;
    expect(engine.state.weather.override).toBeNull();
    expect(snapshot).toEqual(seasonal);
  });

  it("garde la météo de la saison sous un override désactivé", () => {
    const engine = createTestEngine();

    stepWithoutCycle(engine, [override({ ...STORM, enabled: false })]);

    expect(engine.state.weather.override).toEqual({ ...STORM, enabled: false });
    expect(engine.state.weather.snapshot).toEqual(
      engine.state.weather.seasonal,
    );
  });

  it("refuse PLAYER_NOT_FOUND sans modifier l'état", () => {
    const engine = createTestEngine();
    expect(rejectionOf(engine, { ...override(STORM), playerId: "ghost" })).toBe(
      "PLAYER_NOT_FOUND",
    );
  });
});
