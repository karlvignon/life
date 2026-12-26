import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOBBY_CONFIG,
  HOSTED_SIMULATION_SPEED,
  LOBBY_CONFIG_FIELDS,
  LOBBY_CONFIG_KEYS,
  matchSettingsOf,
  fixtureSetupOf,
  resolveLobbyConfig,
  sacredTreesToWinOf,
  seatCount,
} from "./lobbyConfig";

describe("lobby config", () => {
  it("defaults every setting declared in the table", () => {
    for (const key of LOBBY_CONFIG_KEYS) {
      expect(DEFAULT_LOBBY_CONFIG[key]).toBe(LOBBY_CONFIG_FIELDS[key].default);
    }
    expect(resolveLobbyConfig(undefined)).toEqual(DEFAULT_LOBBY_CONFIG);
  });

  it.each([null, 12, "2x2", [], () => 1])(
    "falls back to the defaults for %s",
    (raw) => {
      expect(resolveLobbyConfig(raw)).toEqual(DEFAULT_LOBBY_CONFIG);
    },
  );

  it("keeps a valid value and defaults the settings left out", () => {
    const teamCount = LOBBY_CONFIG_FIELDS.teamCount.max;

    expect(resolveLobbyConfig({ teamCount })).toEqual({
      ...DEFAULT_LOBBY_CONFIG,
      teamCount,
    });
  });

  it("clamps every setting into its bounds and rounds it", () => {
    for (const key of LOBBY_CONFIG_KEYS) {
      const { min, max } = LOBBY_CONFIG_FIELDS[key];
      expect(resolveLobbyConfig({ [key]: max + 1_000 })[key]).toBe(max);
      expect(resolveLobbyConfig({ [key]: min - 1_000 })[key]).toBe(min);
      expect(resolveLobbyConfig({ [key]: min + 0.4 })[key]).toBe(min);
    }
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, "3", null, {}])(
    "defaults a setting given as %s",
    (value) => {
      expect(resolveLobbyConfig({ teamCount: value }).teamCount).toBe(
        LOBBY_CONFIG_FIELDS.teamCount.default,
      );
    },
  );

  it("ignores what the table does not declare", () => {
    const resolved = resolveLobbyConfig({ staminaCostsDisabled: true });

    expect(Object.keys(resolved).sort()).toEqual([...LOBBY_CONFIG_KEYS].sort());
  });

  it("has one seat per player of the roster", () => {
    const config = resolveLobbyConfig({ teamCount: 3, playersPerTeam: 2 });

    expect(seatCount(config)).toBe(config.teamCount * config.playersPerTeam);
  });
});

describe("match settings of a lobby", () => {
  it("turns each setting into the rule of the game it starts", () => {
    const config = resolveLobbyConfig({
      teamCount: 3,
      playersPerTeam: 1,
      staminaRecoveryPerCycle: 7,
    });

    expect(matchSettingsOf(config)).toEqual({
      simulation: HOSTED_SIMULATION_SPEED,
      roster: { teamCount: 3, playersPerTeam: 1 },
      map: { gridWidth: config.gridWidth, gridHeight: config.gridHeight },
      gameData: { staminaRecoveryPerCycle: 7 },
      victory: { sacredTrees: config.sacredTreesToWin },
    });
  });

  it("never asks for more sacred trees than the map has", () => {
    const few = resolveLobbyConfig({ sacredTreeCount: 2, sacredTreesToWin: 5 });
    const none = resolveLobbyConfig({ sacredTreeCount: 0 });

    expect(sacredTreesToWinOf(DEFAULT_LOBBY_CONFIG)).toBe(
      DEFAULT_LOBBY_CONFIG.sacredTreesToWin,
    );
    expect(sacredTreesToWinOf(few)).toBe(few.sacredTreeCount);
    expect(matchSettingsOf(none).victory.sacredTrees).toBe(0);
  });

  it("stays plain data: the client reads it too", () => {
    const settings = matchSettingsOf(DEFAULT_LOBBY_CONFIG);

    expect(structuredClone(settings)).toEqual(settings);
  });
});

describe("fixture setup of a lobby", () => {
  it("plants as many sacred trees as the lobby asks for", () => {
    const config = resolveLobbyConfig({ sacredTreeCount: 5 });

    expect(fixtureSetupOf(config).sacredTrees.count).toBe(5);
    expect(fixtureSetupOf(DEFAULT_LOBBY_CONFIG).sacredTrees.count).toBe(
      DEFAULT_LOBBY_CONFIG.sacredTreeCount,
    );
  });

  it("carries the functions that choose where the fixtures go", () => {
    const setup = fixtureSetupOf(DEFAULT_LOBBY_CONFIG);

    expect(setup.spawns.place).toBeTypeOf("function");
    expect(setup.sacredTrees.place).toBeTypeOf("function");
  });
});
