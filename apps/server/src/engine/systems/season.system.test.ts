import { describe, expect, it } from "vitest";
import { DEFAULT_SEASONS, type SeasonConfig } from "@/shared/content/seasons";
import { createMatchState, GameEngine } from "../engine";
import {
  createTestEngine,
  stepOnce,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { MatchState } from "../types";
import { seasonSystem } from "./season.system";

/** Saisons par défaut, dans l'ordre du calendrier. */
const [FIRST, SECOND, THIRD] = DEFAULT_SEASONS.map(({ name }) => name);

function setup(season?: SeasonConfig) {
  const state: MatchState = createMatchState({ season });
  return {
    state,
    /** Le système seul, sur ce cycle. */
    runCycle(cycle: number): void {
      state.clock.cycle = cycle;
      seasonSystem(state);
    },
  };
}

describe("seasonSystem", () => {
  it("starts on the first season before any cycle", () => {
    const { state } = setup();
    expect(state.season.transition).toMatchObject({
      currentCycle: 0,
      progress: 0,
      currentSeason: { name: FIRST },
      nextSeason: { name: SECOND },
    });
  });

  it("aligns the season state on the simulation cycle", () => {
    const duration = 4;
    const { runCycle, state } = setup({ seasonDurationInCycles: duration });

    runCycle(duration - 1);
    expect(state.season.transition).toMatchObject({
      currentCycle: duration - 1,
      progress: (duration - 1) / duration,
      currentSeason: { name: FIRST },
    });

    runCycle(duration);
    expect(state.season.transition).toMatchObject({
      currentCycle: duration,
      progress: 0,
      currentSeason: { name: SECOND },
      nextSeason: { name: THIRD },
    });

    // Une année complète plus tard.
    runCycle(duration * DEFAULT_SEASONS.length);
    expect(state.season.transition.currentSeason.name).toBe(FIRST);
  });

  it("keeps the same transition object while the cycle does not change", () => {
    const engine = createTestEngine();
    stepOnce(engine);
    stepOnce(engine);
    const transition = engine.state.season.transition;
    expect(transition.currentCycle).toBe(2);

    stepWithoutCycle(engine);
    stepWithoutCycle(engine);

    expect(engine.state.season.transition).toBe(transition);
  });

  it("uses the configured seasons", () => {
    const engine = createTestEngine({
      season: {
        seasonDurationInCycles: 1,
        seasons: [
          { name: "Winter", windStrengthRange: [0, 1], degreeRange: [-5, 0] },
          { name: "Summer", windStrengthRange: [0, 1], degreeRange: [20, 30] },
        ],
      },
    });
    const { season } = engine.state;
    expect(season.transition.currentSeason.name).toBe("Winter");
    stepOnce(engine);
    expect(season.transition.currentSeason.name).toBe("Summer");
    expect(season.transition.nextSeason.name).toBe("Winter");
  });

  it("rejects an invalid calendar", () => {
    expect(() => new GameEngine({ season: { seasons: [] } })).toThrow(
      RangeError,
    );
    expect(
      () => new GameEngine({ season: { seasonDurationInCycles: 0 } }),
    ).toThrow(RangeError);
  });
});
