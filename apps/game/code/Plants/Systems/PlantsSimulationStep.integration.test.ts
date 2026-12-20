import { describe, expect, it } from "vitest";
import {
  CellCommandGatewayResource,
  CellModifierStoreResource,
  CellRevisionResource,
  LivingCellComponentType,
  SimulationCycleResource,
  VitalityComponentType,
  WeatherSnapshotResource,
  type LivingCellData,
} from "../../Core/Contracts/Cell.contract";
import { GameRuntime } from "../../Core/Runtime/GameRuntime";
import { installMapResources } from "../../Map/Resources/installMapResources";
import { SpatialIndexResource } from "../../Map/Resources/SpatialIndex.resource";
import type { BehaviorDefinition } from "../Definitions/BehaviorDefinition";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "../Definitions/catalogs/builtinBehaviors";
import { BehaviorCatalog, registerPlantsFeature } from "../main";

const WIDTH = 7;

function createRuntime(extraBehaviors: BehaviorDefinition[] = []): GameRuntime {
  const runtime = new GameRuntime();
  installMapResources(runtime.world, WIDTH, WIDTH);
  registerPlantsFeature(runtime, {
    behaviorCatalog: new BehaviorCatalog([
      ...BUILTIN_BEHAVIOR_DEFINITIONS,
      ...extraBehaviors,
    ]),
  });
  return runtime;
}

function spawn(
  runtime: GameRuntime,
  cells: ReadonlyArray<Partial<LivingCellData> & { x: number; y: number }>,
): void {
  const gateway = runtime.world.resources.get(CellCommandGatewayResource);
  const commands = runtime.world.commands();
  for (const cell of cells) {
    gateway.spawn(runtime.world, commands, {
      essenceId: "static",
      life: 100,
      maximumLife: 100,
      reproductionPoints: 10,
      playerId: "p1",
      teamId: "blue",
      ...cell,
    });
  }
  commands.flush();
}

function setCycle(runtime: GameRuntime, cycle: number): void {
  runtime.world.resources.get(SimulationCycleResource).current = cycle;
}

function frame(runtime: GameRuntime): void {
  runtime.scheduler.run(runtime.world);
}

function livingPositions(runtime: GameRuntime): string[] {
  const spatial = runtime.world.resources.get(SpatialIndexResource);
  return [...runtime.world.query(LivingCellComponentType)]
    .map(([entity]) => spatial.getIndex(entity)!)
    .sort((left, right) => left - right)
    .map((index) => `${index % WIDTH},${Math.floor(index / WIDTH)}`);
}

function lifeAt(runtime: GameRuntime, x: number, y: number): number | null {
  const entity = runtime.world.resources
    .get(SpatialIndexResource)
    .getAt(x, y, WIDTH);
  return entity === undefined
    ? null
    : runtime.world.requireComponent(entity, VitalityComponentType).life;
}

describe("Plants simulation step across frames", () => {
  it("runs one evolution step per cycle however many frames are rendered", () => {
    const runtime = createRuntime();
    spawn(
      runtime,
      [1, 2, 3].map((x) => ({ x, y: 2, essenceId: "game-of-life" })),
    );

    setCycle(runtime, 1);
    frame(runtime);
    const afterStep = livingPositions(runtime);
    const revision = runtime.world.resources.get(CellRevisionResource).current;
    expect(afterStep).toEqual(["2,1", "2,2", "2,3"]);

    for (let i = 0; i < 5; i++) frame(runtime);
    expect(livingPositions(runtime)).toEqual(afterStep);
    expect(runtime.world.resources.get(CellRevisionResource).current).toBe(
      revision,
    );

    setCycle(runtime, 2);
    frame(runtime);
    expect(livingPositions(runtime)).toEqual(["1,2", "2,2", "3,2"]);
    runtime.destroy();
  });

  it("applies weather damage once per cycle and never before the first cycle", () => {
    const runtime = createRuntime();
    runtime.addResource(WeatherSnapshotResource, {
      cycle: 0,
      season: "Winter",
      degrees: 20,
      windStrength: 0,
    });
    spawn(runtime, [{ x: 2, y: 2, essenceId: "mushroom" }]);

    for (let i = 0; i < 3; i++) frame(runtime);
    expect(lifeAt(runtime, 2, 2)).toBe(100);

    setCycle(runtime, 10);
    for (let i = 0; i < 3; i++) frame(runtime);
    expect(lifeAt(runtime, 2, 2)).toBe(90);
    runtime.destroy();
  });

  it("kills a cell whose life is depleted by weather and runs its death hooks", () => {
    const runtime = createRuntime([
      {
        id: "test-death-mark",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onDeath: [
          {
            type: "modifier:add",
            target: { x: 1, y: 0 },
            key: "tombstone",
            property: "degrees",
            mode: "absolute",
            value: 1,
            lifetime: { type: "permanent" },
          },
        ],
      },
    ]);
    runtime.addResource(WeatherSnapshotResource, {
      cycle: 10,
      season: "Winter",
      degrees: 20,
      windStrength: 0,
    });
    spawn(runtime, [
      {
        x: 2,
        y: 2,
        essenceId: "mushroom",
        life: 10,
        behaviors: [{ behaviorId: "test-death-mark", inheritanceRemaining: 0 }],
      },
    ]);
    setCycle(runtime, 10);
    frame(runtime);

    expect(livingPositions(runtime)).toEqual([]);
    expect(
      runtime.world.resources
        .get(CellModifierStoreResource)
        .get(2 * WIDTH + 3)
        .map(({ key }) => key),
    ).toEqual(["tombstone"]);
    runtime.destroy();
  });

  it("applies cycle hooks once per cycle and to cells born earlier only", () => {
    const runtime = createRuntime([
      {
        id: "test-damage-north",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onCycle: {
          every: 1,
          effects: [{ type: "damage", target: { x: 0, y: -1 }, amount: 1 }],
        },
      },
    ]);
    // Le blinker fait naître (2,1), cible du hook de la cellule centrale.
    spawn(
      runtime,
      [1, 2, 3].map((x) => ({
        x,
        y: 2,
        essenceId: "game-of-life",
        behaviors:
          x === 2
            ? [{ behaviorId: "test-damage-north", inheritanceRemaining: 0 }]
            : [],
      })),
    );
    setCycle(runtime, 1);
    for (let i = 0; i < 3; i++) frame(runtime);

    expect(livingPositions(runtime)).toEqual(["2,1", "2,2", "2,3"]);
    expect(lifeAt(runtime, 2, 1)).toBe(99);
    runtime.destroy();
  });

  it("kills cells whose life is depleted by hook damage, in cascade", () => {
    const explosive: BehaviorDefinition = {
      id: "test-explosive",
      kind: "lifecycle.effects",
      inheritableScore: 0,
      onDeath: [
        { type: "damage", target: { x: 1, y: 0 }, amount: 100 },
        { type: "damage", target: { x: -1, y: 0 }, amount: 100 },
      ],
    };
    const runtime = createRuntime([
      explosive,
      {
        id: "test-detonator",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onCycle: {
          every: 1,
          effects: [{ type: "damage", target: { x: 1, y: 0 }, amount: 100 }],
        },
      },
    ]);
    const explosiveBehavior = [
      { behaviorId: "test-explosive", inheritanceRemaining: 0 },
    ];
    spawn(runtime, [
      {
        x: 0,
        y: 3,
        behaviors: [{ behaviorId: "test-detonator", inheritanceRemaining: 0 }],
      },
      { x: 1, y: 3, behaviors: explosiveBehavior },
      { x: 2, y: 3, behaviors: explosiveBehavior },
      { x: 3, y: 3, behaviors: explosiveBehavior },
      { x: 4, y: 3 },
      { x: 5, y: 3 },
    ]);
    setCycle(runtime, 1);
    frame(runtime);

    // (0,3) est tué par le retour de flamme de (1,3) ; (5,3) est hors portée.
    expect(livingPositions(runtime)).toEqual(["5,3"]);
    runtime.destroy();
  });

  it("lets a hook replace a living cell and limits inherited behaviors", () => {
    const runtime = createRuntime([
      {
        id: "test-duplicate",
        kind: "lifecycle.effects",
        inheritableScore: 1,
        onDeath: [
          {
            type: "spawn-essence",
            target: { x: 1, y: 0 },
            essenceId: "static",
            collision: "replace",
            inheritSourceBehaviors: true,
          },
        ],
      },
      {
        id: "test-self-destruct",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onCycle: {
          every: 1,
          effects: [{ type: "damage", target: { x: 0, y: 0 }, amount: 1_000 }],
        },
      },
    ]);
    spawn(runtime, [
      {
        x: 1,
        y: 1,
        behaviors: [
          { behaviorId: "test-duplicate", inheritanceRemaining: 1 },
          { behaviorId: "test-self-destruct", inheritanceRemaining: -1 },
        ],
      },
      { x: 2, y: 1, life: 42 },
    ]);

    setCycle(runtime, 1);
    frame(runtime);
    // (1,1) meurt et remplace (2,1) par un descendant.
    expect(livingPositions(runtime)).toEqual(["2,1"]);
    expect(lifeAt(runtime, 2, 1)).toBe(100);

    setCycle(runtime, 2);
    frame(runtime);
    // Le descendant porte encore le behavior (budget épuisé) : il engendre
    // un dernier descendant qui, lui, n'en hérite plus.
    expect(livingPositions(runtime)).toEqual(["3,1"]);

    setCycle(runtime, 3);
    frame(runtime);
    expect(livingPositions(runtime)).toEqual([]);
    runtime.destroy();
  });
});
