import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOBBY_CONFIG,
  LOBBY_CONFIG_FIELDS,
  matchSettingsOf,
  presetChoiceOf,
} from "@/shared/content/lobbyConfig";
import { RACE_PRESET } from "@/shared/content/lobbyPresets/race.preset";
import { isInBounds } from "@/shared/content/map/grid";
import { createLobbyPolicy } from "./LobbyPolicy";

/**
 * Une demande valide qui diffère du défaut sur chaque réglage, sans preset :
 * le lobby suit ce qui est demandé.
 */
const REQUESTED = {
  ...Object.fromEntries(
    Object.entries(LOBBY_CONFIG_FIELDS).map(([key, field]) => [
      key,
      field.default === field.min ? field.max : field.min,
    ]),
  ),
  preset: 0,
};
const RACE = presetChoiceOf(RACE_PRESET);

describe("LobbyPolicy", () => {
  it("grants the requested configuration on a dev server", () => {
    const policy = createLobbyPolicy({ dev: true });

    expect(policy.resolve(REQUESTED)).toEqual(REQUESTED);
    expect(policy.devCommands).toBe(true);
  });

  it("still bounds what a dev client asks for", () => {
    const policy = createLobbyPolicy({ dev: true });

    expect(policy.resolve({ teamCount: 1e9 }).teamCount).toBe(
      LOBBY_CONFIG_FIELDS.teamCount.max,
    );
    expect(policy.resolve("garbage")).toEqual(DEFAULT_LOBBY_CONFIG);
  });

  it("hosts the game its lobby describes", () => {
    const policy = createLobbyPolicy({ dev: false });

    expect(policy.matchConfigFor(DEFAULT_LOBBY_CONFIG)).toMatchObject(
      matchSettingsOf(DEFAULT_LOBBY_CONFIG),
    );
  });

  it("lays out a spawn for each player and the sacred trees of its lobby", () => {
    const policy = createLobbyPolicy({ dev: false });
    const config = { ...DEFAULT_LOBBY_CONFIG, gridWidth: 20, gridHeight: 16 };
    const players = ["ada", "bob", "cy", "dee"];
    const grid = { width: config.gridWidth, height: config.gridHeight };

    const layout = policy.layoutFor(config, players);

    expect(layout.spawns.map(({ playerId }) => playerId)).toEqual(players);
    expect(layout.sacredTrees).toHaveLength(config.sacredTreeCount);
    const cells = [...layout.spawns, ...layout.sacredTrees];
    expect(new Set(cells.map(({ x, y }) => `${x},${y}`)).size).toBe(
      cells.length,
    );
    for (const { x, y } of cells) expect(isInBounds(x, y, grid)).toBe(true);
    // Un sacred-tree au bord n'aurait pas ses huit voisines : imprenable.
    for (const { x, y } of layout.sacredTrees) {
      expect(isInBounds(x - 1, y - 1, grid)).toBe(true);
      expect(isInBounds(x + 1, y + 1, grid)).toBe(true);
    }
  });

  it("draws its layouts from the randomness it is given", () => {
    /** Un aléa qui se répète. */
    const seeded = (seed: number) => {
      let state = seed;
      return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x1_0000_0000;
      };
    };
    const layoutOf = (seed: number) =>
      createLobbyPolicy({ dev: false, random: seeded(seed) }).layoutFor(
        DEFAULT_LOBBY_CONFIG,
        ["ada", "bob"],
      );

    expect(layoutOf(1)).toEqual(layoutOf(1));
    expect(layoutOf(1)).not.toEqual(layoutOf(2));
  });

  it("grants the preset a dev client asks for, whatever else it asks", () => {
    const policy = createLobbyPolicy({ dev: true });

    const config = policy.resolve({ ...REQUESTED, preset: RACE });

    expect(config).toEqual({
      ...DEFAULT_LOBBY_CONFIG,
      ...RACE_PRESET.settings,
      preset: RACE,
    });
    // Ses fixtures sont écrites d'avance : l'aléa ne place que les pickups.
    const players = ["ada", "bob"];
    const { pickups, ...fixtures } = policy.layoutFor(config, players);
    const other = createLobbyPolicy({ dev: true, random: () => 0.9 });
    expect(other.layoutFor(config, players)).toMatchObject(fixtures);
    expect(pickups?.sites.length).toBeGreaterThan(0);
  });

  it("imposes the default configuration otherwise", () => {
    const policy = createLobbyPolicy({ dev: false });

    expect(policy.resolve(REQUESTED)).toEqual(DEFAULT_LOBBY_CONFIG);
    expect(policy.resolve({ preset: RACE })).toEqual(DEFAULT_LOBBY_CONFIG);
    expect(policy.devCommands).toBe(false);
  });
});
