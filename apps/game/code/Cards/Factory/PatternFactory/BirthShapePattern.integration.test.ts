import { describe, expect, it } from "vitest";
import {
  BIRTH_FAMILY_IDS,
  BIRTH_SHAPE_IDS,
  layoutBirthShape,
} from "@/shared/contracts/BirthShape";
import { GameBalance } from "../../../Core/Resources/GameBalance.resource";
import { GameBalanceResource } from "../../../Core/Runtime/RuntimeResources";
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
  createEssenceCatalog,
  EssenceCatalogResource,
  EssenceRefComponentType,
  registerPlantsFeature,
} from "../../../Plants/main";
import { WeatherSnapshotResource } from "../../../Core/Contracts/Cell.contract";
import { Placeable } from "../../Model/Placeable";
import { BirthShapePattern } from "./BirthShapePattern.component";

const CASES = BIRTH_FAMILY_IDS.flatMap((familyId) =>
  BIRTH_SHAPE_IDS.map((shapeId) => ({ familyId, shapeId })),
);

describe("birth shape pattern integration", () => {
  it.each(CASES)(
    "places the $familyId $shapeId whose empty cell births next cycle",
    ({ familyId, shapeId }) => {
      const runtime = new GameRuntime();
      const world = runtime.world;
      installMapResources(world, 7, 7);
      registerPlantsFeature(runtime);
      const balance = new GameBalance({
        birthShapes: { [familyId]: shapeId },
        growthCycles: { [familyId]: 0 },
      });
      runtime
        .addResource(GameBalanceResource, balance)
        .addResource(WeatherSnapshotResource, {
          cycle: 0,
          season: "Spring",
          windStrength: 0,
          degrees: 20,
        })
        .addSystem(new PlacementSystem());
      const essence = world.resources.get(EssenceCatalogResource).get(familyId);
      const { birth, parents } = layoutBirthShape(shapeId);
      const placeable = new Placeable(
        new BirthShapePattern(() => balance.getBirthShape(familyId)!, essence),
        2,
        2,
      );
      const grid = world.resources.get(GridResource);
      const spatial = world.resources.get(SpatialIndexResource);

      world.resources.get(MapCommandQueueResource).enqueue({
        kind: "place-cells",
        cells: placeable.getWorldCells().map(({ x, y }) => ({ x, y })),
        template: {
          essenceId: essence.id,
          ...essence.initialState,
          playerId: "player",
          teamId: "team",
        },
      });
      runtime.tick(0);
      expect(spatial.size).toBe(parents.length);
      expect(
        spatial.getAt(2 + birth.x, 2 + birth.y, grid.width),
      ).toBeUndefined();

      world.resources.get(SimulationCycleResource).current = 1;
      runtime.tick(0);

      const born = spatial.getAt(2 + birth.x, 2 + birth.y, grid.width);
      expect(born).toBeDefined();
      expect(world.requireComponent(born!, EssenceRefComponentType)).toEqual({
        essenceId: familyId,
      });
    },
  );

  it("follows a shape changed after the pattern was created", () => {
    const balance = new GameBalance({ birthShapes: { flora: "ring" } });
    const flora = createEssenceCatalog().get("flora");
    const pattern = new BirthShapePattern(
      () => balance.getBirthShape("flora")!,
      flora,
    );
    expect(pattern.getCells()).toHaveLength(8);

    balance.setBirthShape("flora", "cross");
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
