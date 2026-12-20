import { describe, expect, it } from "vitest";
import { createPattern } from "@/shared/cards/CardPattern.catalog";
import { SimulationCycleResource } from "../../../Core/Contracts/Cell.contract";
import { GameRuntime } from "../../../Core/Runtime/GameRuntime";
import {
  GridResource,
  installMapResources,
  MapCommandQueueResource,
  PlacementSystem,
  SpatialIndexResource,
} from "../../../Map/main";
import {
  EssenceCatalogResource,
  EssenceRefComponentType,
  registerPlantsFeature,
} from "../../../Plants/main";
import { WeatherSnapshotResource } from "../../../Core/Contracts/Cell.contract";
import { Placeable } from "../../Model/Placeable";

describe("encoded pattern integration", () => {
  it("places the flora ring whose empty center births next cycle", () => {
    const runtime = new GameRuntime();
    const world = runtime.world;
    installMapResources(world, 7, 7);
    registerPlantsFeature(runtime);
    runtime
      .addResource(WeatherSnapshotResource, {
        cycle: 0,
        season: "Spring",
        windStrength: 0,
        degrees: 20,
      })
      .addSystem(new PlacementSystem());
    const flora = world.resources.get(EssenceCatalogResource).get("flora");
    const placeable = new Placeable(createPattern("flora-birth"), flora, 2, 2);
    const grid = world.resources.get(GridResource);
    const spatial = world.resources.get(SpatialIndexResource);

    world.resources.get(MapCommandQueueResource).enqueue({
      kind: "place-cells",
      cells: placeable.getWorldCells(),
      template: {
        essenceId: flora.id,
        ...flora.initialState,
        playerId: "player",
        teamId: "team",
      },
    });
    runtime.tick(0);
    expect(spatial.size).toBe(placeable.getWorldCells().length);
    expect(spatial.getAt(3, 3, grid.width)).toBeUndefined();

    world.resources.get(SimulationCycleResource).current = 1;
    runtime.tick(0);

    const center = spatial.getAt(3, 3, grid.width);
    expect(center).toBeDefined();
    expect(world.requireComponent(center!, EssenceRefComponentType)).toEqual({
      essenceId: "flora",
    });
  });
});
