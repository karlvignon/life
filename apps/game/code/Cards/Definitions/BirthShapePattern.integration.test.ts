import {
  CellGridResource,
  CellSpatialResource,
} from "../../Core/Contracts/Cell.contract";
import { describe, expect, it } from "vitest";
import {
  BIRTH_FAMILY_IDS,
  BIRTH_SHAPE_IDS,
  layoutBirthShape,
} from "@/shared/contracts/BirthShape";
import { installAttributeResources } from "../../Attributes/main";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import { GameRuntime } from "../../Core/Runtime/GameRuntime";
import { installMapResources, placeCells } from "../../Map/main";
import {
  createEssenceCatalog,
  EssenceCatalogResource,
  EssenceRefComponentType,
  PlantsBalanceResource,
  registerPlantsFeature,
} from "../../Plants/main";
import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import { createBirthShapePattern } from "./BirthShapePattern";

const CASES = BIRTH_FAMILY_IDS.flatMap((familyId) =>
  BIRTH_SHAPE_IDS.map((shapeId) => ({ familyId, shapeId })),
);

describe("birth shape pattern integration", () => {
  it.each(CASES)(
    "places the $familyId $shapeId whose empty cell births next cycle",
    ({ familyId, shapeId }) => {
      const runtime = new GameRuntime();
      const world = runtime.world;
      installAttributeResources(world);
      installMapResources(world, 7, 7);
      registerPlantsFeature(runtime, {
        balance: {
          birthShapes: { [familyId]: shapeId },
          growthCycles: { [familyId]: 0 },
        },
      });
      const balance = world.resources.get(PlantsBalanceResource);
      runtime.addResource(WeatherSnapshotResource, {
        cycle: 0,
        season: "Spring",
        windStrength: 0,
        degrees: 20,
      });
      const essence = world.resources.get(EssenceCatalogResource).get(familyId);
      const { birth, parents } = layoutBirthShape(shapeId);
      const pattern = createBirthShapePattern(
        balance.getBirthShape(familyId)!,
        essence,
      );
      const grid = world.resources.get(CellGridResource);
      const spatial = world.resources.get(CellSpatialResource);

      const commands = world.commands();
      placeCells(world, commands, {
        cells: pattern.getCells().map(({ x, y }) => ({ x: 2 + x, y: 2 + y })),
        template: {
          essenceId: essence.id,
          ...essence.initialState,
          playerId: "player",
          teamId: "team",
        },
      });
      commands.flush();
      runtime.tick(0);
      expect(spatial.size).toBe(parents.length);
      expect(
        spatial.getAt(2 + birth.x, 2 + birth.y, grid.width),
      ).toBeUndefined();

      world.resources.get(SimulationStepResource).cycle = 1;
      runtime.tick(0);

      const born = spatial.getAt(2 + birth.x, 2 + birth.y, grid.width);
      expect(born).toBeDefined();
      expect(world.requireComponent(born!, EssenceRefComponentType)).toEqual({
        essenceId: familyId,
      });
    },
  );

  it("lays out the parents of its shape inside the shape bounds", () => {
    const flora = createEssenceCatalog().get("flora");
    expect(createBirthShapePattern("ring", flora).getCells()).toHaveLength(8);

    const pattern = createBirthShapePattern("cross", flora);
    expect(pattern.getCells()).toEqual(
      layoutBirthShape("cross").parents.map(({ x, y }) => ({
        x,
        y,
        essence: flora,
        behaviors: [],
      })),
    );
    expect(pattern.getBounds()).toEqual({ width: 3, height: 3 });
  });
});
