import { PlayerUiEvents } from "./Resources/PlayerUiEvents.resource";
import { describe, expect, it } from "vitest";
import {
  PlayerIdentityComponentType,
  PlayerIndexResource,
  selectedPlayer,
  StaminaComponentType,
  TeamCatalogResource,
} from "../Core/Contracts/Player.contract";
import { registerCoreFeature } from "../Core/main";
import { FakePlatform } from "../Core/Runtime/FakePlatform";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import { Scheduler } from "../Core/ECS/Scheduler";
import { SystemPhase } from "../Core/ECS/System";
import {
  registerPlayerFeature,
  StaminaLedgerResource,
  type PlayerFeatureConfig,
} from "./main";
import { canAfford, createStamina, recoverStamina } from "./Utilities/Stamina";

function setup(config?: PlayerFeatureConfig, staminaRecoveryPerSecond = 10) {
  const runtime = new GameRuntime();
  registerCoreFeature(runtime, new FakePlatform());
  registerPlayerFeature(runtime, {
    ...config,
    balance: { staminaRecoveryPerSecond },
  });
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

describe("registerPlayerFeature", () => {
  it("creates one entity per local player, two per team, first selected", () => {
    const { world } = setup();
    const players = [...world.query(PlayerIdentityComponentType)].map(
      ([, identity]) => identity,
    );

    expect(players).toEqual([
      { playerId: "local-player", label: "Player 1" },
      { playerId: "local-player-2", label: "Player 2" },
      { playerId: "local-player-3", label: "Player 3" },
      { playerId: "local-player-4", label: "Player 4" },
    ]);
    expect(selectedPlayer(world)).toMatchObject({
      playerId: "local-player",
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
    expect(staminaOf("local-player-2")).toEqual({ current: 100, maximum: 100 });
  });

  it("switches the selected player on request and ignores unknown ids", () => {
    const { events, runtime, world } = setup();

    events.emit("player:select", { playerId: "local-player-3" });
    runtime.tick(0);
    expect(selectedPlayer(world)).toMatchObject({
      playerId: "local-player-3",
      teamId: "red",
    });

    events.emit("player:select", { playerId: "nobody" });
    runtime.tick(0);
    expect(selectedPlayer(world).playerId).toBe("local-player-3");
  });

  it("recovers every player's stamina over real time, capped at the maximum", () => {
    const { runtime, staminaOf } = setup({
      players: [
        { id: "a", teamId: "blue", initialStamina: 0 },
        { id: "b", teamId: "red", initialStamina: 95 },
      ],
    });

    runtime.tick(1_500);

    expect(staminaOf("a").current).toBe(15);
    expect(staminaOf("b").current).toBe(100);
  });

  it("does not recover stamina when the recovery rate is zero", () => {
    const { runtime, staminaOf } = setup(
      { players: [{ id: "a", teamId: "blue", initialStamina: 10 }] },
      0,
    );
    runtime.tick(5_000);
    expect(staminaOf("a").current).toBe(10);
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

describe("stamina rules", () => {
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

  it("affords a cost up to the current reserve", () => {
    const stamina = createStamina({ initialStamina: 30 });

    expect(canAfford(stamina, 30)).toBe(true);
    expect(canAfford(stamina, 31)).toBe(false);
    expect(canAfford(stamina, 0)).toBe(true);
  });

  it("recovers up to the maximum and rejects invalid amounts", () => {
    const stamina = createStamina({ initialStamina: 90 });
    recoverStamina(stamina, 25);
    expect(stamina.current).toBe(100);

    expect(() => recoverStamina(stamina, -1)).toThrow(RangeError);
    expect(() => canAfford(stamina, Number.NaN)).toThrow(RangeError);
  });
});

describe("stamina ledger", () => {
  const PLAYERS = [{ id: "a", teamId: "blue", initialStamina: 30 }];

  function ledgerSetup() {
    const game = setup({ players: PLAYERS }, 0);
    const ledger = game.world.resources.get(StaminaLedgerResource);
    return { ...game, ledger };
  }

  it("debits an affordable cost exactly once", () => {
    const { ledger, staminaOf, world } = ledgerSetup();
    const commands = world.commands();

    expect(ledger.canSpend(world, "a", 20)).toBe(true);
    expect(staminaOf("a").current).toBe(30);
    expect(ledger.spend(world, commands, "a", 20)).toBe(true);
    commands.flush();

    expect(staminaOf("a").current).toBe(10);
  });

  it("refuses what the player cannot pay and leaves the reserve intact", () => {
    const { ledger, staminaOf, world } = ledgerSetup();
    const commands = world.commands();

    expect(ledger.canSpend(world, "a", 31)).toBe(false);
    expect(ledger.spend(world, commands, "a", 31)).toBe(false);
    commands.flush();

    expect(staminaOf("a").current).toBe(30);
  });

  it("sees an earlier spend of the same phase", () => {
    const { ledger, staminaOf, world } = ledgerSetup();
    const commands = world.commands();

    expect(ledger.spend(world, commands, "a", 20)).toBe(true);
    expect(ledger.canSpend(world, "a", 20)).toBe(false);
    expect(ledger.spend(world, commands, "a", 20)).toBe(false);
    commands.flush();

    expect(staminaOf("a").current).toBe(10);
  });

  it.each([
    ["an unknown player", "nobody", 1],
    ["a negative cost", "a", -1],
    ["a cost that is not a number", "a", Number.NaN],
    ["an infinite cost", "a", Number.POSITIVE_INFINITY],
  ])("refuses %s without throwing", (_label, playerId, cost) => {
    const { ledger, staminaOf, world } = ledgerSetup();
    const commands = world.commands();

    expect(ledger.canSpend(world, playerId, cost)).toBe(false);
    expect(ledger.spend(world, commands, playerId, cost)).toBe(false);
    commands.flush();

    expect(staminaOf("a").current).toBe(30);
  });

  it("refunds the debit when the phase fails", () => {
    const { ledger, staminaOf, world } = ledgerSetup();
    const scheduler = new Scheduler()
      .addSystem({
        name: "test.spend",
        phase: SystemPhase.PreSimulation,
        execute: ({ commands }) => {
          ledger.spend(world, commands, "a", 20);
        },
      })
      .addSystem({
        name: "test.fail",
        phase: SystemPhase.PreSimulation,
        after: ["test.spend"],
        execute: () => {
          throw new Error("phase failed");
        },
      });

    expect(() => scheduler.run(world)).toThrow("phase failed");

    expect(staminaOf("a").current).toBe(30);
  });
});
