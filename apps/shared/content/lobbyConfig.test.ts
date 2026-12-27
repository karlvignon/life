import { describe, expect, it } from "vitest";
import { GRID_KINDS } from "./map/mapGrid";
import { squareGrid } from "./map/squareGrid";
import {
  DEFAULT_LOBBY_CONFIG,
  HOSTED_SIMULATION_SPEED,
  LOBBY_CONFIG_FIELDS,
  LOBBY_CONFIG_KEYS,
  matchSettingsOf,
  fixtureSetupOf,
  boundLobbyConfig,
  gridKindChoiceOf,
  gridKindOf,
  presetChoiceOf,
  presetOf,
  resolveLobbyConfig,
  sacredTreesToWinOf,
  seatCount,
} from "./lobbyConfig";
import { LOBBY_PRESETS } from "./lobbyPresets/lobbyPresets";
import { RACE_PRESET } from "./lobbyPresets/race.preset";
import { PICKUP_KINDS, STARTING_PICKUPS } from "./loots";
import { planMatchLayout } from "./matchLayout";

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
      map: {
        gridWidth: config.gridWidth,
        gridHeight: config.gridHeight,
        gridKind: "square",
      },
      gameData: { staminaRecoveryPerCycle: 7 },
      victory: { sacredTrees: config.sacredTreesToWin },
    });
  });

  it("starts a game on the cells the lobby chose, square unless it says so", () => {
    expect(DEFAULT_LOBBY_CONFIG.gridKind).toBe(gridKindChoiceOf("square"));
    expect(gridKindOf(DEFAULT_LOBBY_CONFIG)).toBe("square");

    const hex = resolveLobbyConfig({ gridKind: gridKindChoiceOf("hex") });
    expect(gridKindOf(hex)).toBe("hex");
    expect(matchSettingsOf(hex).map.gridKind).toBe("hex");
    // Hors bornes : ramené au dernier type connu, jamais inconnu.
    expect(GRID_KINDS).toContain(
      gridKindOf(resolveLobbyConfig({ gridKind: 99 })),
    );
    // Un preset qui ne dit rien de ses cases les a carrées.
    for (const preset of LOBBY_PRESETS) {
      if (preset.settings.gridKind !== undefined) continue;
      const lobby = resolveLobbyConfig({
        preset: presetChoiceOf(preset),
        gridKind: gridKindChoiceOf("hex"),
      });
      expect(gridKindOf(lobby)).toBe("square");
    }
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

describe("preset of a lobby", () => {
  const RACE = presetChoiceOf(RACE_PRESET);

  it("has none by default: the lobby follows its own settings", () => {
    expect(DEFAULT_LOBBY_CONFIG.preset).toBe(0);
    expect(presetOf(DEFAULT_LOBBY_CONFIG)).toBeNull();
    expect(LOBBY_CONFIG_FIELDS.preset.max).toBe(LOBBY_PRESETS.length);
    LOBBY_PRESETS.forEach((preset, index) => {
      expect(presetChoiceOf(preset)).toBe(index + 1);
      expect(presetOf({ preset: index + 1 })).toBe(preset);
    });
  });

  it("decides the whole lobby: its settings, and the default for the others", () => {
    const asked = {
      preset: RACE,
      teamCount: LOBBY_CONFIG_FIELDS.teamCount.max,
      gridWidth: LOBBY_CONFIG_FIELDS.gridWidth.max,
      staminaRecoveryPerCycle: 7,
    };

    const config = resolveLobbyConfig(asked);

    expect(config).toEqual({
      ...DEFAULT_LOBBY_CONFIG,
      ...RACE_PRESET.settings,
      preset: RACE,
    });
    // Relue, une configuration résolue ne change plus.
    expect(resolveLobbyConfig(config)).toEqual(config);
  });

  it("keeps what was asked beside it, for the form that comes back to it", () => {
    const asked = { preset: RACE, teamCount: 3, gridWidth: 50 };

    const draft = boundLobbyConfig(asked);

    expect(draft).toEqual({ ...DEFAULT_LOBBY_CONFIG, ...asked });
    expect(boundLobbyConfig({ ...draft, preset: 0 })).toEqual(
      resolveLobbyConfig({ ...asked, preset: 0 }),
    );
    // Hors de ses bornes, il est lu comme les autres réglages.
    expect(boundLobbyConfig({ teamCount: 1e9 }).teamCount).toBe(
      LOBBY_CONFIG_FIELDS.teamCount.max,
    );
  });

  it("gives its own fixtures, in place of the scattered ones", () => {
    const request = {
      grid: squareGrid({
        width: RACE_PRESET.settings.gridWidth!,
        height: 200,
      }),
      playerIds: ["ada", "bob"],
    };
    const layoutOf = (preset: number, seed: number) =>
      planMatchLayout(fixtureSetupOf(resolveLobbyConfig({ preset })), {
        ...request,
        random: () => seed,
      });

    expect(fixtureSetupOf(resolveLobbyConfig({ preset: RACE }))).toMatchObject(
      RACE_PRESET.fixtures,
    );
    const { spawns, sacredTrees } = layoutOf(RACE, 0.1);
    expect(layoutOf(RACE, 0.8)).toMatchObject({ spawns, sacredTrees });
    expect(layoutOf(0, 0.1)).not.toEqual(layoutOf(0, 0.8));
  });
});

describe("fixture setup of a lobby", () => {
  it.each([0, presetChoiceOf(RACE_PRESET)])(
    "scatters the starting pickups of each kind, where they can be surrounded (preset %s)",
    (preset) => {
      const config = resolveLobbyConfig({ preset });
      const grid = squareGrid({
        width: config.gridWidth,
        height: config.gridHeight,
      });

      const { pickups } = planMatchLayout(fixtureSetupOf(config), {
        grid,
        playerIds: Array.from({ length: seatCount(config) }, (_, i) => `p${i}`),
        random: Math.random,
      });

      for (const kind of PICKUP_KINDS) {
        expect(
          pickups!.sites.filter((site) => site.kind === kind),
        ).toHaveLength(STARTING_PICKUPS[kind]);
      }
      for (const { x, y } of pickups!.sites) {
        for (const { x: dx, y: dy } of grid.neighborOffsets) {
          expect(grid.contains(x + dx, y + dy)).toBe(true);
        }
      }
    },
  );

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
