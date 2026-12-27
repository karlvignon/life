import { describe, expect, it } from "vitest";
import { squareGrid } from "../map/squareGrid";
import {
  LOBBY_CONFIG_FIELDS,
  presetChoiceOf,
  resolveLobbyConfig,
  seatCount,
  type LobbyConfigKey,
} from "../lobbyConfig";
import { planMatchLayout } from "../matchLayout";
import { fixedMapPreset } from "./fixedMapPreset";
import type { LobbyPreset } from "./LobbyPreset";
import { LOBBY_PRESETS } from "./lobbyPresets";
import { RACE_PRESET } from "./race.preset";

/** La partie que ce preset lance : sa configuration et sa disposition. */
function gameOf(preset: LobbyPreset, random: () => number = () => 0) {
  const config = resolveLobbyConfig({ preset: presetChoiceOf(preset) });
  const playerIds = Array.from(
    { length: seatCount(config) },
    (_, index) => `player-${index + 1}`,
  );
  return {
    config,
    playerIds,
    layout: planMatchLayout(preset.fixtures, {
      grid: squareGrid({ width: config.gridWidth, height: config.gridHeight }),
      playerIds,
      random,
    }),
  };
}

describe("lobby presets", () => {
  it("each have their own id and name", () => {
    expect(LOBBY_PRESETS.length).toBeGreaterThan(0);
    for (const read of ["id", "label"] as const) {
      const values = LOBBY_PRESETS.map((preset) => preset[read]);
      expect(new Set(values).size).toBe(values.length);
      for (const value of values) expect(value.trim()).not.toBe("");
    }
  });

  it("only set lobby settings, at values a lobby may have", () => {
    for (const { id, settings } of LOBBY_PRESETS) {
      for (const [key, value] of Object.entries(settings)) {
        const field = LOBBY_CONFIG_FIELDS[key as LobbyConfigKey];
        expect(field, `${id}.${key}`).toBeDefined();
        expect(key, id).not.toBe("preset");
        expect(Number.isInteger(value), `${id}.${key}`).toBe(true);
        expect(value, `${id}.${key}`).toBeGreaterThanOrEqual(field.min);
        expect(value, `${id}.${key}`).toBeLessThanOrEqual(field.max);
      }
    }
  });

  it("each start the game of the lobby they create", () => {
    for (const preset of LOBBY_PRESETS) {
      const { config, playerIds, layout } = gameOf(preset);

      expect(config, preset.id).toMatchObject(preset.settings);
      expect(layout.spawns.map(({ playerId }) => playerId)).toEqual(playerIds);
      expect(layout.sacredTrees, preset.id).toHaveLength(
        config.sacredTreeCount,
      );
    }
  });
});

describe("race preset", () => {
  it("is a narrow, long map for two players and one sacred tree to take", () => {
    expect(RACE_PRESET.label).toBe("Race");
    expect(RACE_PRESET.settings).toEqual({
      gridWidth: 30,
      gridHeight: 100,
      teamCount: 2,
      playersPerTeam: 1,
      sacredTreeCount: 1,
      sacredTreesToWin: 1,
    });
  });

  it("starts both players on row 10, a third and two thirds of the way across, and plants the tree mid-width on row 90", () => {
    expect(gameOf(RACE_PRESET).layout).toEqual({
      spawns: [
        { playerId: "player-1", x: 10, y: 10 },
        { playerId: "player-2", x: 20, y: 10 },
      ],
      sacredTrees: [{ x: 15, y: 90 }],
    });
  });

  it("is the same whatever the randomness", () => {
    expect(gameOf(RACE_PRESET, () => 0.9).layout).toEqual(
      gameOf(RACE_PRESET).layout,
    );
  });
});

describe("fixedMapPreset", () => {
  const map = {
    id: "arena",
    label: "Arena",
    width: 20,
    height: 12,
    spawns: [
      { x: 2, y: 2 },
      { x: 17, y: 2 },
      { x: 2, y: 9 },
      { x: 17, y: 9 },
    ],
    sacredTrees: [
      { x: 10, y: 3 },
      { x: 10, y: 8 },
    ],
  };

  it("reads the size, the roster and the trees off the drawing", () => {
    expect(fixedMapPreset(map).settings).toEqual({
      gridWidth: 20,
      gridHeight: 12,
      teamCount: 4,
      playersPerTeam: 1,
      sacredTreeCount: 2,
      sacredTreesToWin: 2,
    });
  });

  it("makes teams and sets what the drawing does not say, never against it", () => {
    const preset = fixedMapPreset({
      ...map,
      playersPerTeam: 2,
      sacredTreesToWin: 1,
      settings: { staminaRecoveryPerCycle: 3, gridWidth: 99 },
    });

    expect(preset.settings).toEqual({
      gridWidth: 20,
      gridHeight: 12,
      teamCount: 2,
      playersPerTeam: 2,
      sacredTreeCount: 2,
      sacredTreesToWin: 1,
      staminaRecoveryPerCycle: 3,
    });
  });

  it("places its fixtures on the cells of the drawing", () => {
    const { fixtures } = fixedMapPreset(map);
    const request = {
      grid: squareGrid({ width: map.width, height: map.height }),
      taken: [],
      random: () => 0,
    };

    expect(fixtures.spawns.place({ ...request, count: 4 })).toEqual(map.spawns);
    expect(fixtures.sacredTrees.count).toBe(2);
    expect(fixtures.sacredTrees.place({ ...request, count: 2 })).toEqual(
      map.sacredTrees,
    );
  });

  it("refuses spawns that do not make whole teams", () => {
    expect(() => fixedMapPreset({ ...map, playersPerTeam: 3 })).toThrow(
      "preset arena: 4 spawns do not make teams of 3",
    );
  });
});
