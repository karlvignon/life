import { describe, expect, it } from "vitest";
import {
  PlayerIdentityComponentType,
  PlayerIndexResource,
  selectedPlayer,
  StaminaComponentType,
  TeamCatalogResource,
} from "../Core/Contracts/Player.contract";
import { installCoreState, registerCoreClient } from "../Core/main";
import { FakePlatform } from "../Core/Runtime/FakePlatform";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  installPlayerState,
  PlayerUiEvents,
  registerPlayerClient,
  type PlayerClientConfig,
  type PlayerRosterConfig,
} from "./main";
import { createStamina } from "./Utilities/Stamina";

type PlayerFeatureConfig = PlayerRosterConfig & PlayerClientConfig;

function setup(config: PlayerFeatureConfig = {}) {
  const runtime = new GameRuntime();
  installCoreState(runtime);
  registerCoreClient(runtime, new FakePlatform());
  installPlayerState(runtime, config);
  registerPlayerClient(runtime, config);
  const world = runtime.world;
  return {
    runtime,
    world,
    events: PlayerUiEvents.of(world),
    staminaOf(playerId: string) {
      const entity = world.resources.get(PlayerIndexResource).get(playerId)!;
      return world.requireComponent(entity, StaminaComponentType);
    },
  };
}

describe("players on the client", () => {
  it("creates one entity per local player, two per team, first selected", () => {
    const { world } = setup();
    const players = [...world.query(PlayerIdentityComponentType)].map(
      ([, identity]) => identity,
    );

    expect(players).toEqual([
      { playerId: "player-1", label: "Player 1" },
      { playerId: "player-2", label: "Player 2" },
      { playerId: "player-3", label: "Player 3" },
      { playerId: "player-4", label: "Player 4" },
    ]);
    expect(selectedPlayer(world)).toMatchObject({
      playerId: "player-1",
      teamId: "blue",
    });
    expect([...world.resources.get(TeamCatalogResource).keys()]).toEqual([
      "blue",
      "red",
    ]);
  });

  it("applies the primary player override to the first player only", () => {
    const { staminaOf, world } = setup({
      primary: { id: "karl", maximumStamina: 40, initialStamina: 15 },
    });

    expect(selectedPlayer(world).playerId).toBe("karl");
    expect(staminaOf("karl")).toEqual({ current: 15, maximum: 40 });
    expect(staminaOf("player-2")).toEqual({ current: 100, maximum: 100 });
  });

  it("switches the selected player on request and ignores unknown ids", () => {
    const { events, runtime, world } = setup();

    events.emit("player:select", { playerId: "player-3" });
    runtime.tick(0);
    expect(selectedPlayer(world)).toMatchObject({
      playerId: "player-3",
      teamId: "red",
    });

    events.emit("player:select", { playerId: "nobody" });
    runtime.tick(0);
    expect(selectedPlayer(world).playerId).toBe("player-3");
  });

  it.each<[string, PlayerFeatureConfig, string]>([
    ["an empty roster", { players: [] }, "player roster must not be empty"],
    [
      "a duplicate player id",
      {
        players: [
          { id: "a", teamId: "blue" },
          { id: "a", teamId: "red" },
        ],
      },
      "Duplicate player id: a",
    ],
    [
      "an unknown team",
      { players: [{ id: "a", teamId: "green" }] },
      "Unknown team id: green",
    ],
    [
      "an empty player id",
      { players: [{ id: " ", teamId: "blue" }] },
      "player id must not be empty",
    ],
    [
      "an empty player label",
      { players: [{ id: "a", label: " ", teamId: "blue" }] },
      "player label must not be empty",
    ],
    [
      "a duplicate team id",
      {
        teams: [
          { id: "blue", label: "Blue", color: 1 },
          { id: "blue", label: "Blue bis", color: 2 },
        ],
      },
      "Duplicate team id: blue",
    ],
    [
      "an invalid team color",
      { teams: [{ id: "blue", label: "Blue", color: -1 }] },
      "team color must be a non-negative safe integer",
    ],
  ])("rejects %s", (_label, config, message) => {
    expect(() => setup(config)).toThrow(message);
  });
});

describe("the stamina a player starts with", () => {
  it("starts full by default and clamps the initial value to the maximum", () => {
    expect(createStamina()).toEqual({ current: 100, maximum: 100 });
    expect(createStamina({ maximumStamina: 20, initialStamina: 50 })).toEqual({
      current: 20,
      maximum: 20,
    });
  });

  it("rejects invalid stamina configuration", () => {
    expect(() => createStamina({ maximumStamina: 0 })).toThrow(RangeError);
    expect(() => createStamina({ maximumStamina: Number.NaN })).toThrow(
      RangeError,
    );
    expect(() => createStamina({ initialStamina: -1 })).toThrow(RangeError);
  });
});
