import { describe, expect, it } from "vitest";
import { GameOfLifeEssence } from "../../Plants/Components/Essences/GameOfLife/GameOfLifeEssence.component";
import { MapComponent } from "../../Map/Components/Map.component";
import { Placeable } from "../../Cards/Model/Placeable";
import { createPattern } from "@/shared/cards/CardPattern.catalog";
import { placeTestCells } from "../../Map/testFixtures";
import { SeasonsManager } from "../../Season/Model/SeasonManager";
import { Weather } from "../../Weather/Model/Weather";
import type { WeatherSnapshot } from "@/shared/contracts/Weather";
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

interface SimulationState {
  readonly map: MapComponent;
  readonly season: SeasonsManager;
  readonly weather: Weather;
  inputApplied: boolean;
}

interface ExtractedFrame {
  readonly cycle: number;
  readonly weather: Readonly<WeatherSnapshot>;
  readonly livingCells: readonly { readonly x: number; readonly y: number }[];
}

const SimulationResource = defineResource<SimulationState>(
  "integration.simulation",
);
const ExtractedFrameResource = defineResource<{
  current: ExtractedFrame | null;
}>("integration.extracted");
const RenderedFrameResource = defineResource<{
  current: ExtractedFrame | null;
}>("integration.rendered");

describe("browserless game lifecycle", () => {
  it("processes real input, clock, season, weather, map and extracted rendering", () => {
    const map = new MapComponent(9, 9);
    const runtime = new GameRuntime();
    runtime
      .addResource(GameClockResource, new GameCycleComponent())
      .addResource(SimulationSpeedResource, { stepsPerSecond: 1 })
      .addResource(SimulationResource, {
        map,
        season: new SeasonsManager(),
        weather: new Weather(),
        inputApplied: false,
      })
      .addResource(ExtractedFrameResource, { current: null })
      .addResource(RenderedFrameResource, { current: null })
      .addSystem({
        name: "integration.input",
        phase: SystemPhase.Input,
        execute: ({ world }) => {
          const state = world.resources.get(SimulationResource);
          if (state.inputApplied) return;
          const placeable = Placeable.centerOnGrid(
            createPattern("blinker"),
            new GameOfLifeEssence(),
            state.map.gridWidth,
            state.map.gridHeight,
          );
          placeTestCells(
            state.map,
            placeable.getWorldCells(),
            placeable.getEssence(),
          );
          state.inputApplied = true;
        },
      })
      .addSystem(new GameCycleSystem())
      .addSystem({
        name: "integration.simulation",
        phase: SystemPhase.Simulation,
        after: ["core.game-clock"],
        execute: ({ world }) => {
          const state = world.resources.get(SimulationResource);
          for (const event of world.resources
            .get(DomainEventsResource)
            .drain("simulation")) {
            if (event.type !== "simulation:cycle-advanced") continue;
            const cycle = (event.payload as { cycle: number }).cycle;
            const transition = state.season.syncToCycle(cycle);
            if (transition) state.weather.updateFromSeason(transition);
            state.map.step(cycle, state.weather.getSnapshot());
          }
        },
      })
      .addSystem({
        name: "integration.extract",
        phase: SystemPhase.RenderExtraction,
        execute: ({ world }) => {
          const state = world.resources.get(SimulationResource);
          const frame = Object.freeze({
            cycle: world.resources.get(GameClockResource).getCurrentCycle(),
            weather: state.weather.getSnapshot(),
            livingCells: Object.freeze(
              state.map
                .getLivingSnapshots()
                .map(({ x, y }) => Object.freeze({ x, y })),
            ),
          });
          world.resources.get(ExtractedFrameResource).current = frame;
        },
      })
      .addSystem({
        name: "integration.render",
        phase: SystemPhase.Render,
        execute: ({ world }) => {
          world.resources.get(RenderedFrameResource).current =
            world.resources.get(ExtractedFrameResource).current;
        },
      });

    runtime.tick(1_000);

    const extracted = runtime.world.resources.get(
      ExtractedFrameResource,
    ).current;
    expect(extracted?.cycle).toBe(1);
    expect(extracted?.weather.cycle).toBe(1);
    expect(extracted?.livingCells).toHaveLength(3);
    expect(runtime.world.resources.get(RenderedFrameResource).current).toBe(
      extracted,
    );
  });
});
