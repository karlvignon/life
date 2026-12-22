import { NO_GROWTH_CYCLES } from "@/shared/contracts/Growth";
import { describe, expect, it } from "vitest";
import {
  installAttributeResources,
  ModifierStoreResource,
} from "../../Attributes/main";
import {
  CellCommandGatewayResource,
  CellGridResource,
  CellSpatialResource,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import { GameRuntime } from "../../Core/Runtime/GameRuntime";
import { installMapResources } from "../../Map/Resources/installMapResources";
import { registerPlantsFeature } from "../main";

describe("Plants ECS systems", () => {
  it("declares and executes Evolution -> Growth -> Competition -> Inheritance -> Merge -> Weather -> Lifecycle", () => {
    const runtime = new GameRuntime();
    installAttributeResources(runtime.world);
    installMapResources(runtime.world, 5, 5);
    registerPlantsFeature(runtime, {
      balance: { growthCycles: NO_GROWTH_CYCLES },
    });
    expect(runtime.scheduler.getExecutionOrder()).toEqual([
      // La porte de pas, que Plants installe quand Core n'est pas là.
      "core.simulation-step",
      "plants.evolution",
      "plants.growth",
      "plants.birth-competition",
      "plants.behavior-inheritance",
      "plants.generation-merge",
      "plants.weather-effects",
      "plants.lifecycle",
    ]);

    const gateway = runtime.world.resources.get(CellCommandGatewayResource);
    const commands = runtime.world.commands();
    for (const x of [1, 2, 3]) {
      gateway.spawn(runtime.world, commands, {
        x,
        y: 2,
        essenceId: "game-of-life",
        life: 100,
        maximumLife: 100,
        reproductionPoints: 10,
        playerId: "p1",
        teamId: "blue",
      });
    }
    commands.flush();
    runtime.world.resources.get(SimulationStepResource).cycle = 1;
    runtime.scheduler.run(runtime.world);

    const grid = runtime.world.resources.get(CellGridResource);
    const spatial = runtime.world.resources.get(CellSpatialResource);
    expect(spatial.getAt(2, 1, grid.width)).toBeDefined();
    expect(spatial.getAt(2, 2, grid.width)).toBeDefined();
    expect(spatial.getAt(2, 3, grid.width)).toBeDefined();
    expect(spatial.getAt(1, 2, grid.width)).toBeUndefined();
    expect(spatial.getAt(3, 2, grid.width)).toBeUndefined();
    runtime.destroy();
  });

  it("applies deterministic weather rules through component deltas", () => {
    const runtime = new GameRuntime();
    installAttributeResources(runtime.world);
    installMapResources(runtime.world, 5, 5);
    registerPlantsFeature(runtime, {
      balance: { growthCycles: NO_GROWTH_CYCLES },
    });
    runtime.addResource(WeatherSnapshotResource, {
      cycle: 10,
      season: "Winter",
      degrees: 20,
      windStrength: 0,
    });
    const gateway = runtime.world.resources.get(CellCommandGatewayResource);
    const commands = runtime.world.commands();
    gateway.spawn(runtime.world, commands, {
      x: 2,
      y: 2,
      essenceId: "mushroom",
      life: 100,
      maximumLife: 100,
      reproductionPoints: 10,
      playerId: "p1",
      teamId: "blue",
    });
    commands.flush();
    runtime.world.resources.get(SimulationStepResource).cycle = 10;
    runtime.scheduler.run(runtime.world);
    const entity = runtime.world.resources
      .get(CellSpatialResource)
      .getAt(2, 2, 5)!;
    expect(
      runtime.world.requireComponent(entity, VitalityComponentType).life,
    ).toBe(90);
    runtime.destroy();
  });

  it("turns lifecycle hooks into modifiers that may target empty cells", () => {
    const runtime = new GameRuntime();
    installAttributeResources(runtime.world);
    installMapResources(runtime.world, 5, 5);
    registerPlantsFeature(runtime, {
      balance: { growthCycles: NO_GROWTH_CYCLES },
    });
    const gateway = runtime.world.resources.get(CellCommandGatewayResource);
    const commands = runtime.world.commands();
    gateway.spawn(runtime.world, commands, {
      x: 2,
      y: 2,
      essenceId: "tree",
      life: 100,
      maximumLife: 100,
      reproductionPoints: 10,
      playerId: "p1",
      teamId: "blue",
    });
    commands.flush();
    runtime.world.resources.get(SimulationStepResource).cycle = 1;
    runtime.scheduler.run(runtime.world);
    const modifiers = runtime.world.resources.get(ModifierStoreResource);
    expect(modifiers.getAt(2, 1)).toEqual([
      expect.objectContaining({
        key: "tree-neighbor-temperature",
        attribute: "degrees",
        value: -2,
      }),
    ]);
    runtime.destroy();
  });
});
