import { describe, expect, it } from "vitest";
import {
  PlayerIndexResource,
  StaminaComponentType,
} from "../../Core/Contracts/Player.contract";
import { Scheduler } from "../../Core/ECS/Scheduler";
import { World } from "../../Core/ECS/World";
import {
  BehaviorSetComponentType,
  type BehaviorInstance,
} from "../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { OwnershipComponentType } from "../Components/Ownership.component";
import { ReproductionComponentType } from "../Components/Reproduction.component";
import { GridResource } from "../Resources/Grid.resource";
import { installMapResources } from "../Resources/installMapResources";
import {
  MapCommandQueueResource,
  type PlacementTemplate,
} from "../Resources/MapCommandQueue.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";
import { packIndex } from "../Types/Grid.type";
import {
  validatePlacement,
  validateSeeding,
} from "../Utilities/PlacementRules";
import { collectSeedRangeCoverage } from "../Utilities/SeedRange";
import { screenToGrid } from "../Utilities/Viewport";
import { PlacementSystem } from "./Placement.system";

const WIDTH = 12;
const HEIGHT = 10;

const SEED_RANGE = (value: unknown): BehaviorInstance => ({
  behaviorId: "seed-range",
  inheritanceRemaining: -1,
  state: { value },
});
const BLIND_SEEDING: BehaviorInstance = {
  behaviorId: "blind-seeding",
  inheritanceRemaining: 0,
};

function template(overrides: Partial<PlacementTemplate> = {}) {
  return {
    essenceId: "mushroom",
    life: 100,
    maximumLife: 100,
    reproductionPoints: 10,
    playerId: "p1",
    teamId: "blue",
    ...overrides,
  } satisfies PlacementTemplate;
}

function setup() {
  const world = new World();
  installMapResources(world, WIDTH, HEIGHT);
  const scheduler = new Scheduler().addSystem(new PlacementSystem());
  const queue = world.resources.get(MapCommandQueueResource);
  const spatial = world.resources.get(SpatialIndexResource);
  return {
    world,
    queue,
    spatial,
    /** Pose sans règle de semis, pour préparer un état de carte. */
    place(
      cells: ReadonlyArray<{ x: number; y: number }>,
      overrides: Partial<PlacementTemplate> = {},
    ): void {
      queue.enqueue({
        kind: "place-cells",
        cells,
        template: template(overrides),
      });
      scheduler.run(world);
    },
    run(command: Parameters<typeof queue.enqueue>[0]) {
      const id = queue.enqueue(command);
      scheduler.run(world);
      return queue.getResult(id);
    },
    addPlayer(playerId: string, current: number) {
      const entity = world.createEntity();
      const stamina = { current, maximum: 100 };
      world.addComponent(entity, StaminaComponentType, stamina);
      if (!world.resources.has(PlayerIndexResource)) {
        world.resources.add(PlayerIndexResource, new Map());
      }
      world.resources.get(PlayerIndexResource).set(playerId, entity);
      return stamina;
    },
  };
}

describe("validatePlacement", () => {
  it("accepts empty cells and cells already holding the same essence", () => {
    const { place, world } = setup();
    place([{ x: 2, y: 2 }]);

    expect(
      validatePlacement(
        world,
        [
          { x: 2, y: 2 },
          { x: 3, y: 2 },
        ],
        "mushroom",
      ),
    ).toEqual({ accepted: true });
  });

  it.each([
    ["empty-placement", []],
    ["out-of-bounds", [{ x: WIDTH, y: 0 }]],
    ["out-of-bounds", [{ x: 0, y: -1 }]],
    [
      "duplicate-position",
      [
        { x: 1, y: 1 },
        { x: 1, y: 1 },
      ],
    ],
    ["essence-conflict", [{ x: 2, y: 2 }]],
  ])("rejects with %s", (reason, cells) => {
    const { place, world } = setup();
    place([{ x: 2, y: 2 }], { essenceId: "flora" });

    expect(validatePlacement(world, cells, "mushroom")).toEqual({
      accepted: false,
      reason,
    });
  });
});

describe("placement of a pattern mixing essences", () => {
  it("checks each cell against its own essence", () => {
    const { place, world } = setup();
    place([{ x: 2, y: 2 }], { essenceId: "flora" });

    expect(
      validatePlacement(
        world,
        [
          { x: 2, y: 2, essenceId: "flora" },
          { x: 3, y: 2 },
        ],
        "mushroom",
      ),
    ).toEqual({ accepted: true });
    expect(
      validatePlacement(world, [{ x: 2, y: 2, essenceId: "tree" }], "flora"),
    ).toEqual({ accepted: false, reason: "essence-conflict" });
  });

  it("spawns each cell with its own essence and state over the template", () => {
    const { run, spatial, world } = setup();

    expect(
      run({
        kind: "place-cells",
        cells: [
          { x: 1, y: 1 },
          { x: 2, y: 1, essenceId: "mushroom-sprout", reproductionPoints: 7 },
        ],
        template: template(),
      }),
    ).toEqual({ accepted: true });

    const cellAt = (x: number) => {
      const entity = spatial.getAt(x, 1, WIDTH)!;
      return {
        essenceId: world.requireComponent(entity, EssenceRefComponentType)
          .essenceId,
        reproductionPoints: world.requireComponent(
          entity,
          ReproductionComponentType,
        ).points,
        playerId: world.requireComponent(entity, OwnershipComponentType)
          .playerId,
      };
    };
    expect(cellAt(1)).toEqual({
      essenceId: "mushroom",
      reproductionPoints: 10,
      playerId: "p1",
    });
    expect(cellAt(2)).toEqual({
      essenceId: "mushroom-sprout",
      reproductionPoints: 7,
      playerId: "p1",
    });
  });
});

describe("placement of a pattern whose cells carry their own behaviors", () => {
  const POWER: BehaviorInstance = {
    behaviorId: "power",
    inheritanceRemaining: 2,
  };
  const behaviorsAt = (
    { spatial, world }: ReturnType<typeof setup>,
    x: number,
  ) =>
    world.requireComponent(
      spatial.getAt(x, 1, WIDTH)!,
      BehaviorSetComponentType,
    ).behaviors;

  it("adds the behaviors of a cell to those of the template, for that cell only", () => {
    const game = setup();

    expect(
      game.run({
        kind: "place-cells",
        cells: [
          { x: 1, y: 1 },
          { x: 2, y: 1, behaviors: [POWER] },
          { x: 3, y: 1, behaviors: [] },
        ],
        template: template({ behaviors: [SEED_RANGE(3)] }),
      }),
    ).toEqual({ accepted: true });

    expect(behaviorsAt(game, 1)).toEqual([SEED_RANGE(3)]);
    expect(behaviorsAt(game, 2)).toEqual([SEED_RANGE(3), POWER]);
    expect(behaviorsAt(game, 3)).toEqual([SEED_RANGE(3)]);
  });

  it("lets a cell replace the template behavior of the same id", () => {
    const game = setup();

    game.run({
      kind: "place-cells",
      cells: [{ x: 1, y: 1, behaviors: [SEED_RANGE(5)] }],
      template: template({ behaviors: [SEED_RANGE(3), POWER] }),
    });

    expect(behaviorsAt(game, 1)).toEqual([POWER, SEED_RANGE(5)]);
  });

  it("keeps the behavior ids of a template declared without instances", () => {
    const game = setup();

    game.run({
      kind: "place-cells",
      cells: [{ x: 1, y: 1, behaviors: [POWER] }],
      template: template({ behaviorIds: ["blind-seeding"] }),
    });

    expect(behaviorsAt(game, 1).map(({ behaviorId }) => behaviorId)).toEqual([
      "blind-seeding",
      "power",
    ]);
  });

  it("gives its own behaviors to a cell placed over an existing one", () => {
    const game = setup();
    game.place([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ]);

    game.run({
      kind: "place-cells",
      cells: [
        { x: 1, y: 1 },
        { x: 2, y: 1, behaviors: [POWER] },
      ],
      template: template({ behaviors: [SEED_RANGE(3)] }),
    });

    expect(behaviorsAt(game, 1)).toEqual([SEED_RANGE(3)]);
    expect(behaviorsAt(game, 2)).toEqual([SEED_RANGE(3), POWER]);
  });
});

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

  it("ignores other teams, cells without range and malformed ranges", () => {
    const { place, world } = setup();
    place([{ x: 1, y: 1 }], { behaviors: [SEED_RANGE(2)], teamId: "red" });
    place([{ x: 5, y: 5 }]);
    place([{ x: 7, y: 7 }], { behaviors: [SEED_RANGE("3")] });
    place([{ x: 9, y: 7 }], { behaviors: [SEED_RANGE(-1)] });

    expect(collectSeedRangeCoverage(world, "blue").size).toBe(0);
    expect(collectSeedRangeCoverage(world, "red").size).toBe(16);
  });

  it("covers only its own cell with a zero range", () => {
    const { place, world } = setup();
    place([{ x: 5, y: 5 }], { behaviors: [SEED_RANGE(0)] });

    expect([...collectSeedRangeCoverage(world, "blue")]).toEqual([
      packIndex(5, 5, WIDTH),
    ]);
  });
});

describe("validateSeeding", () => {
  it("requires every cell of the pattern inside the team's seed range", () => {
    const { place, world } = setup();
    place([{ x: 5, y: 5 }], { behaviors: [SEED_RANGE(2)] });

    expect(
      validateSeeding(
        world,
        [
          { x: 6, y: 5 },
          { x: 7, y: 5 },
        ],
        template(),
      ),
    ).toEqual({ accepted: true });
    expect(
      validateSeeding(
        world,
        [
          { x: 7, y: 5 },
          { x: 8, y: 5 },
        ],
        template(),
      ),
    ).toEqual({ accepted: false, reason: "out-of-seed-range" });
  });

  it("lets a blind seeding pattern land anywhere", () => {
    const { world } = setup();
    expect(
      validateSeeding(
        world,
        [{ x: 0, y: 0 }],
        template({ behaviors: [BLIND_SEEDING] }),
      ),
    ).toEqual({ accepted: true });
    expect(
      validateSeeding(
        world,
        [{ x: 0, y: 0 }],
        template({ behaviorIds: ["blind-seeding"] }),
      ),
    ).toEqual({ accepted: true });
  });

  it("still applies the geometric rules to a blind seeding pattern", () => {
    const { place, world } = setup();
    place([{ x: 2, y: 2 }], { essenceId: "flora" });

    expect(
      validateSeeding(
        world,
        [{ x: 2, y: 2 }],
        template({ behaviors: [BLIND_SEEDING] }),
      ),
    ).toEqual({ accepted: false, reason: "essence-conflict" });
  });

  it("rejects a placement without author", () => {
    const { world } = setup();
    expect(
      validateSeeding(world, [{ x: 0, y: 0 }], template({ playerId: " " })),
    ).toEqual({ accepted: false, reason: "missing-player" });
  });
});

describe("PlacementSystem rules and payment", () => {
  it("applies seeding rules only when the command asks for them", () => {
    const { run, spatial } = setup();

    expect(
      run({
        kind: "place-cells",
        rules: "seeding",
        cells: [{ x: 3, y: 3 }],
        template: template(),
      }),
    ).toEqual({ accepted: false, reason: "out-of-seed-range" });
    expect(spatial.size).toBe(0);

    expect(
      run({
        kind: "place-cells",
        cells: [{ x: 3, y: 3 }],
        template: template(),
      }),
    ).toEqual({ accepted: true });
    expect(spatial.size).toBe(1);
  });

  it("debits the author's stamina once the placement is accepted", () => {
    const { addPlayer, run, spatial } = setup();
    const stamina = addPlayer("p1", 50);

    const result = run({
      kind: "place-cells",
      staminaCost: 30,
      cells: [
        { x: 3, y: 3 },
        { x: 4, y: 3 },
      ],
      template: template(),
    });

    expect(result).toEqual({ accepted: true });
    expect(stamina.current).toBe(20);
    expect(spatial.size).toBe(2);
  });

  it("places nothing and keeps the stamina when the author cannot pay", () => {
    const { addPlayer, run, spatial } = setup();
    const stamina = addPlayer("p1", 29);

    const result = run({
      kind: "place-cells",
      staminaCost: 30,
      cells: [{ x: 3, y: 3 }],
      template: template(),
    });

    expect(result).toEqual({ accepted: false, reason: "insufficient-stamina" });
    expect(stamina.current).toBe(29);
    expect(spatial.size).toBe(0);
  });

  it("keeps the stamina when the placement itself is rejected", () => {
    const { addPlayer, run } = setup();
    const stamina = addPlayer("p1", 50);

    const result = run({
      kind: "place-cells",
      staminaCost: 30,
      cells: [{ x: WIDTH, y: 0 }],
      template: template(),
    });

    expect(result).toEqual({ accepted: false, reason: "out-of-bounds" });
    expect(stamina.current).toBe(50);
  });

  it("rejects a paid placement from an unknown author or with an invalid cost", () => {
    const { addPlayer, run, spatial } = setup();
    addPlayer("p1", 50);

    for (const command of [
      { staminaCost: 1, template: template({ playerId: "ghost" }) },
      { staminaCost: -5, template: template() },
      { staminaCost: Number.NaN, template: template() },
    ]) {
      expect(
        run({ kind: "place-cells", cells: [{ x: 3, y: 3 }], ...command }),
      ).toEqual({ accepted: false, reason: "insufficient-stamina" });
    }
    expect(spatial.size).toBe(0);
  });
});

describe("screenToGrid", () => {
  const grid = { width: 4, height: 3 };

  it("maps screen pixels to cells through the viewport origin", () => {
    const viewport = { cellSize: 16, scale: 1, originX: 5, originY: 7 };

    expect(screenToGrid(viewport, grid, 5, 7)).toEqual({ x: 0, y: 0 });
    expect(screenToGrid(viewport, grid, 20.9, 22.9)).toEqual({ x: 0, y: 0 });
    expect(screenToGrid(viewport, grid, 21, 23)).toEqual({ x: 1, y: 1 });
    expect(
      screenToGrid(viewport, grid, 5 + 4 * 16 - 1, 7 + 3 * 16 - 1),
    ).toEqual({ x: 3, y: 2 });
  });

  it("accounts for the viewport scale", () => {
    const viewport = { cellSize: 16, scale: 2, originX: 5, originY: 7 };

    expect(screenToGrid(viewport, grid, 5 + 31, 7 + 31)).toEqual({
      x: 0,
      y: 0,
    });
    expect(screenToGrid(viewport, grid, 5 + 32, 7 + 64)).toEqual({
      x: 1,
      y: 2,
    });
    expect(screenToGrid(viewport, grid, 5 + 4 * 32, 7)).toBeNull();
  });

  it("returns null outside the grid", () => {
    const viewport = { cellSize: 16, scale: 1, originX: 5, originY: 7 };

    expect(screenToGrid(viewport, grid, 4, 7)).toBeNull();
    expect(screenToGrid(viewport, grid, 5, 6)).toBeNull();
    expect(screenToGrid(viewport, grid, 5 + 4 * 16, 7)).toBeNull();
    expect(screenToGrid(viewport, grid, 5, 7 + 3 * 16)).toBeNull();
  });

  it("matches the installed grid resource", () => {
    const { world } = setup();
    expect(
      screenToGrid(
        { cellSize: 10, scale: 1, originX: 0, originY: 0 },
        world.resources.get(GridResource),
        WIDTH * 10 - 1,
        HEIGHT * 10 - 1,
      ),
    ).toEqual({ x: WIDTH - 1, y: HEIGHT - 1 });
  });
});
