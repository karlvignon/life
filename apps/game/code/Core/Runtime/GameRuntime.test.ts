import { describe, expect, it } from "vitest";
import { GameCycleComponent } from "../Components/GameCycle.component";
import { defineResource } from "../ECS/ComponentType";
import { SystemPhase } from "../ECS/System";
import { GameCycleSystem } from "../Systems/GameCycle.system";
import { GameRuntime } from "./GameRuntime";
import {
  DomainEventsResource,
  GameClockResource,
  SimulationSpeedResource,
} from "./RuntimeResources";

interface LifecycleState {
  input: string | null;
  season: number;
  weather: number;
  mapGeneration: number;
  extractedGeneration: number;
  renderedGeneration: number;
}

const LifecycleResource = defineResource<LifecycleState>("test.lifecycle");

describe("GameRuntime", () => {
  it("runs a complete browserless frame in explicit phase order", () => {
    const runtime = new GameRuntime();
    const calls: string[] = [];
    runtime
      .addResource(GameClockResource, new GameCycleComponent())
      .addResource(SimulationSpeedResource, { stepsPerSecond: 2 })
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
      .addSystem(new GameCycleSystem())
      .addSystem({
        name: "season-weather-map",
        phase: SystemPhase.Simulation,
        after: ["core.game-clock"],
        reads: [DomainEventsResource],
        writes: [LifecycleResource],
        execute: ({ world }) => {
          for (const event of world.resources
            .get(DomainEventsResource)
            .drain("simulation")) {
            if (event.type !== "simulation:cycle-advanced") continue;
            const state = world.resources.get(LifecycleResource);
            const cycle = (event.payload as { cycle: number }).cycle;
            calls.push("simulation");
            state.season = cycle;
            state.weather = state.season * 10;
            state.mapGeneration = state.weather + 1;
          }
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

  it("is deterministic for identical inputs", () => {
    const execute = (): readonly number[] => {
      const runtime = new GameRuntime();
      const cycles: number[] = [];
      runtime
        .addResource(GameClockResource, new GameCycleComponent())
        .addResource(SimulationSpeedResource, { stepsPerSecond: 4 })
        .addSystem(new GameCycleSystem());
      runtime.world.resources
        .get(DomainEventsResource)
        .on("simulation:cycle-advanced", ({ cycle }) => cycles.push(cycle));
      runtime.addSystem({
        name: "dispatch",
        phase: SystemPhase.PostSimulation,
        execute: ({ world }) => {
          world.resources.get(DomainEventsResource).flush();
        },
      });
      for (const dt of [100, 150, 500, 250]) runtime.tick(dt);
      return cycles;
    };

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
