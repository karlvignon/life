import { seedRangeBehavior } from "@/server/src/content/cards/SeedRange";
import { describe, expect, it } from "vitest";
import { cellRecord } from "../Testing/cellRecord";
import {
  InnateModifierSourceResource,
  installAttributeState,
} from "../../Attributes/main";
import {
  CellCommandGatewayResource,
  type CellRecord,
} from "../../Core/Contracts/Cell.contract";
import { World } from "../../Core/ECS/World";
import {
  BehaviorCatalogResource,
  type BehaviorInstance,
  createBehaviorCatalog,
  createEssenceCatalog,
  EssenceCatalogResource,
  PLANTS_INNATE_MODIFIER_SOURCE,
  toBehaviorInstance,
} from "../../Plants/main";
import { installMapResources } from "../Resources/installMapResources";
import { packIndex } from "../Types/Grid.type";
import { collectSeedRangeCoverage } from "./SeedRange";

const WIDTH = 12;
const HEIGHT = 10;

/** Portées de semis connues du catalogue de ces tests. */
const SEED_RANGES = [0, 1, 2, 3, 5].map(seedRangeBehavior);
const SEED_RANGE = (value: number): BehaviorInstance => {
  if (!SEED_RANGES.some(({ id }) => id === seedRangeBehavior(value).id)) {
    throw new RangeError(`seed range ${value} is not in the test catalog`);
  }
  return toBehaviorInstance(seedRangeBehavior(value));
};
/** Comportement porteur d'une progression propre à la cellule. */
const MARK = (cursor: number): BehaviorInstance => ({
  behaviorId: "mark",
  inheritanceRemaining: -1,
  state: { kind: "sequence-cursor", cursor },
});
const BLIND_SEEDING: BehaviorInstance = {
  behaviorId: "blind-seeding",
  inheritanceRemaining: 0,
};

function setup() {
  const world = new World();
  installAttributeState(world);
  installMapResources(world, WIDTH, HEIGHT);
  // La portée de semis est un attribut : elle se lit dans les catalogues.
  const behaviors = createBehaviorCatalog(SEED_RANGES);
  world.resources.add(BehaviorCatalogResource, behaviors);
  world.resources.add(EssenceCatalogResource, createEssenceCatalog(behaviors));
  world.resources.add(
    InnateModifierSourceResource,
    PLANTS_INNATE_MODIFIER_SOURCE,
  );
  return {
    world,
    /** Fait apparaître des cellules, comme à l'arrivée d'une trame. */
    place(
      cells: ReadonlyArray<{ x: number; y: number }>,
      overrides: Partial<CellRecord> = {},
    ): void {
      const commands = world.commands();
      const gateway = world.resources.get(CellCommandGatewayResource);
      for (const { x, y } of cells) {
        gateway.restore(
          world,
          commands,
          cellRecord({
            x,
            y,
            essenceId: "mushroom",
            life: 100,
            maximumLife: 100,
            reproductionPoints: 10,
            playerId: "p1",
            teamId: "blue",
            ...overrides,
          }),
        );
      }
      commands.flush();
    },
  };
}

describe("collectSeedRangeCoverage", () => {
  it("covers a square around each seeding cell of the team, clamped to the grid", () => {
    const { place, world } = setup();
    place([{ x: 1, y: 1 }], { behaviors: [SEED_RANGE(2)] });
    place([{ x: 10, y: 8 }], { behaviors: [SEED_RANGE(1)] });

    const coverage = collectSeedRangeCoverage(world, "blue");

    // (0..3, 0..3) pour la première, (9..11, 7..9) pour la seconde.
    expect(coverage.size).toBe(4 * 4 + 3 * 3);
    expect(coverage.has(packIndex(3, 3, WIDTH))).toBe(true);
    expect(coverage.has(packIndex(4, 3, WIDTH))).toBe(false);
    expect(coverage.has(packIndex(11, 9, WIDTH))).toBe(true);
  });

  it("ignores other teams, cells without range and unknown behaviors", () => {
    const { place, world } = setup();
    place([{ x: 1, y: 1 }], { behaviors: [SEED_RANGE(2)], teamId: "red" });
    place([{ x: 5, y: 5 }]);
    // Ni l'un ni l'autre ne modifie l'attribut `seedRange`.
    place([{ x: 7, y: 7 }], { behaviors: [MARK(3)] });
    place([{ x: 9, y: 7 }], { behaviors: [BLIND_SEEDING] });

    expect(collectSeedRangeCoverage(world, "blue").size).toBe(0);
    expect(collectSeedRangeCoverage(world, "red").size).toBe(16);
  });

  it("adds up the seed ranges a cell carries", () => {
    const { place, world } = setup();
    place([{ x: 5, y: 5 }], { behaviors: [SEED_RANGE(1), SEED_RANGE(2)] });

    // Rayon 3 : (2..8, 2..8).
    expect(collectSeedRangeCoverage(world, "blue").size).toBe(7 * 7);
  });

  it("does not seed with a zero range, whatever declares it", () => {
    const { place, world } = setup();
    // Seule la valeur compte : porter le comportement ne suffit pas.
    place([{ x: 5, y: 5 }], { behaviors: [SEED_RANGE(0)] });

    expect(collectSeedRangeCoverage(world, "blue").size).toBe(0);
  });

  it("covers its own cell and its neighbours with a range of one", () => {
    const { place, world } = setup();
    place([{ x: 5, y: 5 }], { behaviors: [SEED_RANGE(1)] });

    const covered = collectSeedRangeCoverage(world, "blue");
    expect(covered.size).toBe(3 * 3);
    expect(covered.has(packIndex(5, 5, WIDTH))).toBe(true);
  });
});
