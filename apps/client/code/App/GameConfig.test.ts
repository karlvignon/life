import { describe, expect, it } from "vitest";
import { gameRulesOf, withGameRules, type GameConfig } from "./GameConfig";
import type { GameRulesConfig } from "./GameRules";

/** Un client qui regarde la carte en volume, avec ses propres réglages. */
const CLIENT: GameConfig = {
  map: {
    cellSize: 1,
    camera: "orbit",
    tileInfoLayout: {
      anchor: { x: 0, y: 1 },
      horizontalAlign: "start",
      verticalAlign: "end",
    },
    gridWidth: 10,
    gridHeight: 10,
    gridKind: "square",
  },
  simulation: { initialSpeed: 1 },
  controlledPlayers: ["player:1"],
};

/** Les règles que l'autorité lui envoie : une autre carte, un autre rythme. */
const RULES: GameRulesConfig = {
  map: { gridWidth: 48, gridHeight: 32, gridKind: "hex" },
  simulation: { initialSpeed: 4 },
};

describe("withGameRules", () => {
  it("keeps how the client looks at the map, and takes the grid of the rules", () => {
    const config = withGameRules(CLIENT, RULES);

    expect(config.map).toEqual({
      cellSize: CLIENT.map?.cellSize,
      camera: CLIENT.map?.camera,
      tileInfoLayout: CLIENT.map?.tileInfoLayout,
      ...RULES.map,
    });
  });

  it("keeps the orbit camera even when the rules say nothing of the map", () => {
    const config = withGameRules(CLIENT, {});

    expect(config.map?.camera).toBe(CLIENT.map?.camera);
    // La grille est une règle : celle du client ne survit pas.
    expect(config.map?.gridWidth).toBeUndefined();
    expect(config.map?.gridKind).toBeUndefined();
  });

  it("leaves the camera unset for a client that never chose one", () => {
    const config = withGameRules({}, RULES);

    expect(config.map?.camera).toBeUndefined();
    expect(config.map).toMatchObject({ ...RULES.map });
  });

  it("replaces the rules of the client and keeps what only concerns it", () => {
    const config = withGameRules(CLIENT, RULES);

    expect(config.simulation).toEqual(RULES.simulation);
    expect(config.controlledPlayers).toEqual(CLIENT.controlledPlayers);
  });
});

describe("gameRulesOf", () => {
  it("leaves the camera and the cell size out of the rules: they are the client's", () => {
    expect(gameRulesOf(CLIENT).map).toEqual({
      gridWidth: CLIENT.map?.gridWidth,
      gridHeight: CLIENT.map?.gridHeight,
      gridKind: CLIENT.map?.gridKind,
    });
  });
});
