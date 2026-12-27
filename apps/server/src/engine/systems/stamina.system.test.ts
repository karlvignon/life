import { describe, expect, it } from "vitest";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "@/shared/content/roster";
import type { TeamId } from "@/shared/content/teams";
import { createTestEngine } from "../Testing/fixtures";

const RECOVERY = 10;
const MAXIMUM = 100;

interface TestPlayer {
  readonly id: string;
  readonly teamId: TeamId;
  readonly initialStamina: number;
}

function setup(
  players: ReadonlyArray<TestPlayer>,
  staminaRecoveryPerCycle = RECOVERY,
) {
  const engine = createTestEngine({ gameData: { staminaRecoveryPerCycle } });
  for (const { id, teamId, initialStamina } of players) {
    engine.addPlayer(id, { teamId, maximumStamina: MAXIMUM, initialStamina });
  }
  return {
    engine,
    /** Durée d'un pas qui produit un cycle, à la vitesse de la partie. */
    cycleMs: 1_000 / engine.state.clock.stepsPerSecond,
    staminaOf: (playerId: string) => engine.state.players.get(playerId)!,
  };
}

describe("staminaSystem", () => {
  it("recovers every player's stamina each cycle, capped at the maximum", () => {
    const { cycleMs, engine, staminaOf } = setup([
      { id: "a", teamId: BLUE_TEAM_ID, initialStamina: 0 },
      { id: "b", teamId: RED_TEAM_ID, initialStamina: MAXIMUM - RECOVERY / 2 },
    ]);

    engine.step(cycleMs, []);
    engine.step(cycleMs, []);

    expect(staminaOf("a").stamina).toBe(2 * RECOVERY);
    expect(staminaOf("b").stamina).toBe(staminaOf("b").maximumStamina);
  });

  it("recovers stamina once per cycle, however many frames it lasts", () => {
    const { cycleMs, engine, staminaOf } = setup([
      { id: "a", teamId: BLUE_TEAM_ID, initialStamina: 0 },
    ]);

    engine.step(cycleMs / 2, []);
    expect(staminaOf("a").stamina).toBe(0);
    engine.step(cycleMs / 2, []);
    expect(staminaOf("a").stamina).toBe(RECOVERY);
    engine.step(cycleMs / 4, []);
    engine.step(cycleMs / 4, []);
    expect(staminaOf("a").stamina).toBe(RECOVERY);
  });

  it("does not recover stamina while the simulation is paused", () => {
    const { cycleMs, engine, staminaOf } = setup([
      { id: "a", teamId: BLUE_TEAM_ID, initialStamina: 0 },
    ]);
    engine.state.clock.stepsPerSecond = 0;

    for (let frame = 0; frame < 5; frame++) engine.step(cycleMs, []);

    expect(staminaOf("a").stamina).toBe(0);
  });

  it("does not recover stamina when the recovery per cycle is zero", () => {
    const { cycleMs, engine, staminaOf } = setup(
      [{ id: "a", teamId: BLUE_TEAM_ID, initialStamina: 10 }],
      0,
    );
    for (let cycle = 0; cycle < 5; cycle++) engine.step(cycleMs, []);
    expect(staminaOf("a").stamina).toBe(10);
  });
});
