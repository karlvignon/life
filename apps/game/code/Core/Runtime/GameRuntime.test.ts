import { describe, expect, it } from "vitest";
import {
  createSimulationStep,
  SimulationControlEvents,
  SimulationStepResource,
} from "../Contracts/Simulation.contract";
import { defineResource } from "../ECS/ComponentType";
import { SystemPhase } from "../ECS/System";
import { GameClock } from "../Resources/GameClock.resource";
import { GameCycleSystem } from "../Systems/GameCycle.system";
import { GameRuntime } from "./GameRuntime";
import { GameClockResource, SimulationSpeedResource } from "./RuntimeResources";

interface LifecycleState {
  input: string | null;
  season: number;
  weather: number;
  mapGeneration: number;
  extractedGeneration: number;
  renderedGeneration: number;
}

const LifecycleResource = defineResource<LifecycleState>("test.lifecycle");

function createClockedRuntime(stepsPerSecond: number): GameRuntime {
  const runtime = new GameRuntime();
  SimulationControlEvents.install(runtime.world);
  return runtime
    .addResource(GameClockResource, new GameClock())
    .addResource(SimulationStepResource, createSimulationStep())
    .addResource(SimulationSpeedResource, {
      stepsPerSecond,
      minimum: 0,
      maximum: 100,
    })
    .addSystem(new GameCycleSystem());
}

describe("GameRuntime", () => {
  it("runs a complete browserless frame in explicit phase order", () => {
    const runtime = createClockedRuntime(2);
    const calls: string[] = [];
    runtime
      .addResource(LifecycleResource, {
        input: null,
        season: 0,
        weather: 0,
        mapGeneration: 0,
        extractedGeneration: 0,
        renderedGeneration: 0,
      })
      .addSystem({
        name: "input",
        phase: SystemPhase.Input,
        writes: [LifecycleResource],
        execute: ({ world }) => {
          calls.push("input");
          world.resources.get(LifecycleResource).input = "advance";
        },
      })
      .addSystem({
        name: "season-weather-map",
        phase: SystemPhase.Simulation,
        reads: [SimulationStepResource],
        writes: [LifecycleResource],
        execute: ({ world }) => {
          const state = world.resources.get(LifecycleResource);
          const cycle = world.resources.get(SimulationStepResource).cycle;
          calls.push("simulation");
          state.season = cycle;
          state.weather = state.season * 10;
          state.mapGeneration = state.weather + 1;
        },
      })
      .addSystem({
        name: "extract",
        phase: SystemPhase.RenderExtraction,
        execute: ({ world }) => {
          calls.push("extract");
          const state = world.resources.get(LifecycleResource);
          state.extractedGeneration = state.mapGeneration;
        },
      })
      .addSystem({
        name: "render",
        phase: SystemPhase.Render,
        execute: ({ world }) => {
          calls.push("render");
          const state = world.resources.get(LifecycleResource);
          state.renderedGeneration = state.extractedGeneration;
        },
      });

    runtime.tick(500);

    expect(calls).toEqual(["input", "simulation", "extract", "render"]);
    expect(runtime.world.resources.get(LifecycleResource)).toEqual({
      input: "advance",
      season: 1,
      weather: 10,
      mapGeneration: 11,
      extractedGeneration: 11,
      renderedGeneration: 11,
    });
  });

  it("advances at most one simulation cycle per frame", () => {
    const runtime = createClockedRuntime(10);
    const cycle = runtime.world.resources.get(SimulationStepResource);

    runtime.tick(1_000);
    expect(cycle.cycle).toBe(1);
    runtime.tick(0);
    expect(cycle.cycle).toBe(2);
  });

  it("is deterministic for identical inputs", () => {
    const execute = (): readonly number[] => {
      const runtime = createClockedRuntime(4);
      const cycles: number[] = [];
      for (const dt of [100, 150, 500, 250]) {
        runtime.tick(dt);
        cycles.push(runtime.world.resources.get(SimulationStepResource).cycle);
      }
      return cycles;
    };

    expect(execute()).toEqual([0, 1, 2, 3]);
    expect(execute()).toEqual(execute());
  });

  it("destroys subscriptions and resources once, in reverse order", () => {
    const runtime = new GameRuntime();
    const calls: string[] = [];
    runtime.addDisposable(() => calls.push("first"));
    runtime.addDisposable(() => calls.push("second"));

    runtime.destroy();
    runtime.destroy();

    expect(calls).toEqual(["second", "first"]);
    expect(() => runtime.tick(1)).toThrow(/destroyed/);
  });
});
