import { describe, expect, it } from "vitest";
import { createMatchState, GameEngine } from "../engine";
import type { MatchConfig } from "../rules";
import { clockSystem } from "./clock.system";

/** Partie dont l'horloge tourne à cette vitesse, en cycles par seconde. */
function clockedAt(stepsPerSecond: number): MatchConfig {
  return {
    simulation: {
      initialSpeed: stepsPerSecond,
      minSpeed: 0,
      maxSpeed: stepsPerSecond,
    },
  };
}

describe("clockSystem", () => {
  it("advances at most one simulation cycle per frame", () => {
    const state = createMatchState(clockedAt(10));

    clockSystem(state, 1_000);
    expect(state.clock.cycle).toBe(1);
    expect(state.clock.cycleOpened).toBe(true);
    // Le retard gardé vaut un cycle, pas davantage.
    clockSystem(state, 0);
    expect(state.clock.cycle).toBe(2);
    expect(state.clock.cycleOpened).toBe(true);
    clockSystem(state, 0);
    expect(state.clock.cycle).toBe(2);
    expect(state.clock.cycleOpened).toBe(false);
  });

  it("is deterministic for identical inputs", () => {
    const execute = (): readonly number[] => {
      const engine = new GameEngine(clockedAt(4));
      const cycles: number[] = [];
      for (const dt of [100, 150, 500, 250]) {
        engine.step(dt, []);
        cycles.push(engine.state.clock.cycle);
      }
      return cycles;
    };

    expect(execute()).toEqual([0, 1, 2, 3]);
    expect(execute()).toEqual(execute());
  });
});
