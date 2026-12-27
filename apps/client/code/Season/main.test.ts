import { describe, expect, it } from "vitest";
import {
  createSimulationStep,
  SimulationStepResource,
} from "../Core/Contracts/Simulation.contract";
import { SeasonStateResource } from "../Core/Contracts/Season.contract";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import { registerSeasonFeature, type SeasonConfig } from "./main";

function setup(config?: SeasonConfig) {
  const runtime = new GameRuntime().addResource(
    SimulationStepResource,
    createSimulationStep(),
  );
  registerSeasonFeature(runtime, config);
  const world = runtime.world;
  return {
    runtime,
    state: world.resources.get(SeasonStateResource),
    runCycle(cycle: number): void {
      world.resources.get(SimulationStepResource).cycle = cycle;
      runtime.tick(0);
    },
  };
}

describe("registerSeasonFeature", () => {
  it("starts on the first season before any cycle", () => {
    const { state } = setup();
    expect(state.transition).toMatchObject({
      currentCycle: 0,
      progress: 0,
      currentSeason: { name: "Spring" },
      nextSeason: { name: "Summer" },
    });
  });

  it("aligns the season state on the simulation cycle", () => {
    const { runCycle, state } = setup({ seasonDurationInCycles: 4 });

    runCycle(3);
    expect(state.transition).toMatchObject({
      currentCycle: 3,
      progress: 0.75,
      currentSeason: { name: "Spring" },
    });

    runCycle(4);
    expect(state.transition).toMatchObject({
      currentCycle: 4,
      progress: 0,
      currentSeason: { name: "Summer" },
      nextSeason: { name: "Autumn" },
    });

    runCycle(16);
    expect(state.transition.currentSeason.name).toBe("Spring");
  });

  it("keeps the same transition object while the cycle does not change", () => {
    const { runCycle, runtime, state } = setup();
    runCycle(2);
    const transition = state.transition;

    runtime.tick(16);
    runtime.tick(16);

    expect(state.transition).toBe(transition);
  });

  it("uses the configured seasons", () => {
    const { runCycle, state } = setup({
      seasonDurationInCycles: 1,
      seasons: [
        { name: "Winter", windStrengthRange: [0, 1], degreeRange: [-5, 0] },
        { name: "Summer", windStrengthRange: [0, 1], degreeRange: [20, 30] },
      ],
    });
    expect(state.transition.currentSeason.name).toBe("Winter");
    runCycle(1);
    expect(state.transition.currentSeason.name).toBe("Summer");
    expect(state.transition.nextSeason.name).toBe("Winter");
  });

  it("rejects an invalid calendar", () => {
    expect(() => setup({ seasons: [] })).toThrow(RangeError);
    expect(() => setup({ seasonDurationInCycles: 0 })).toThrow(RangeError);
  });
});
