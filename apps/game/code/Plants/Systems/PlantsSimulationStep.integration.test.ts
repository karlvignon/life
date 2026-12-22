import { installSimulationStep } from "../../Core/main";
import {
  NO_GROWTH_CYCLES,
  type GrowthCyclesByFamily,
} from "@/shared/contracts/Growth";
import { describe, expect, it } from "vitest";
import {
  AttributeChangeLogResource,
  installAttributeResources,
  ModifierExpirationSystem,
  ModifierStoreResource,
} from "../../Attributes/main";
import {
  CellCommandGatewayResource,
  CellRevisionResource,
  CellSpatialResource,
  GridPositionComponentType,
  LivingCellTag,
  type LivingCellData,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import { GameRuntime } from "../../Core/Runtime/GameRuntime";
import { installMapResources } from "../../Map/Resources/installMapResources";
import type {
  BehaviorDefinition,
  DegreeDamageBehaviorDefinition,
  LifecycleEffectsDefinition,
} from "@/shared/contracts/Behavior";
import {
  BUILTIN_BEHAVIOR_DEFINITIONS,
  FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID,
} from "../Definitions/catalogs/builtinBehaviors";
import { BehaviorCatalog, registerPlantsFeature } from "../main";

const WIDTH = 7;

/** Règles intégrées dont les tests dérivent leurs valeurs attendues. */
const COLD = BUILTIN_BEHAVIOR_DEFINITIONS.find(
  ({ id }) => id === "mushroom-cold-damage",
) as DegreeDamageBehaviorDefinition;
const TREE_AURA = (
  BUILTIN_BEHAVIOR_DEFINITIONS.find(
    ({ id }) => id === "tree-temperature-aura",
  ) as LifecycleEffectsDefinition
).onBirth!.find((effect) => effect.type === "modifier:add")!;

function createRuntime(
  extraBehaviors: BehaviorDefinition[] = [],
  // Adulte à la naissance, sauf pour le test qui fixe une durée de pousse.
  growthCycles: GrowthCyclesByFamily = NO_GROWTH_CYCLES,
): GameRuntime {
  const runtime = new GameRuntime();
  installAttributeResources(runtime.world);
  installMapResources(runtime.world, WIDTH, WIDTH);
  // Sans horloge : chaque test pose le cycle, la porte de Core en fait un pas.
  installSimulationStep(runtime);
  registerPlantsFeature(runtime, {
    behaviorCatalog: new BehaviorCatalog([
      ...BUILTIN_BEHAVIOR_DEFINITIONS,
      ...extraBehaviors,
    ]),
    balance: { growthCycles },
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
  runtime.world.resources.get(SimulationStepResource).cycle = cycle;
}

function frame(runtime: GameRuntime): void {
  runtime.scheduler.run(runtime.world);
}

function livingPositions(runtime: GameRuntime): string[] {
  const spatial = runtime.world.resources.get(CellSpatialResource);
  return [...runtime.world.query(LivingCellTag)]
    .map(([entity]) => spatial.getIndex(entity)!)
    .sort((left, right) => left - right)
    .map((index) => `${index % WIDTH},${Math.floor(index / WIDTH)}`);
}

function lifeAt(runtime: GameRuntime, x: number, y: number): number | null {
  const entity = runtime.world.resources
    .get(CellSpatialResource)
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
            attribute: "degrees",
            operation: "add",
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
        .get(ModifierStoreResource)
        .getAt(3, 2)
        .map(({ key }) => key),
    ).toEqual(["tombstone"]);
    runtime.destroy();
  });

  it("spares a damage-immune cell from the weather and halves a half reduction", () => {
    const runtime = createRuntime([
      {
        id: "test-half-armour",
        kind: "cell.modifiers",
        inheritableScore: 0,
        modifiers: [
          { attribute: "damageResistance", operation: "add", value: 0.5 },
        ],
      },
    ]);
    runtime.addResource(WeatherSnapshotResource, {
      cycle: COLD.every,
      season: "Winter",
      degrees: COLD.thresholdDegrees - 1,
      windStrength: 0,
    });
    spawn(runtime, [
      { x: 1, y: 1, essenceId: "mushroom" },
      {
        x: 3,
        y: 3,
        essenceId: "mushroom",
        behaviors: [
          {
            behaviorId: FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID,
            inheritanceRemaining: 0,
          },
        ],
      },
      {
        x: 5,
        y: 5,
        essenceId: "mushroom",
        behaviors: [
          { behaviorId: "test-half-armour", inheritanceRemaining: 0 },
        ],
      },
    ]);
    setCycle(runtime, COLD.every);
    frame(runtime);

    expect(lifeAt(runtime, 1, 1)).toBe(100 - COLD.lifeLoss);
    expect(lifeAt(runtime, 3, 3)).toBe(100);
    expect(lifeAt(runtime, 5, 5)).toBe(100 - COLD.lifeLoss / 2);
    runtime.destroy();
  });

  it("cools the neighbours of a tree below the cold threshold of a mushroom", () => {
    if (TREE_AURA.type !== "modifier:add") throw new Error("unexpected aura");
    // Juste au-dessus du seuil : seule l'aura de l'arbre fait passer dessous.
    const degrees = COLD.thresholdDegrees + 1;
    expect(degrees + TREE_AURA.value).toBeLessThan(COLD.thresholdDegrees);
    const runtime = createRuntime();
    runtime.addResource(WeatherSnapshotResource, {
      cycle: COLD.every,
      season: "Winter",
      degrees,
      windStrength: 0,
    });
    spawn(runtime, [
      { x: 2, y: 2, essenceId: "tree" },
      { x: 3, y: 2, essenceId: "mushroom" },
      { x: 5, y: 5, essenceId: "mushroom" },
    ]);
    // Première frame : l'arbre pose son aura, hors cycle de dégâts.
    setCycle(runtime, 1);
    frame(runtime);
    expect(lifeAt(runtime, 3, 2)).toBe(100);

    setCycle(runtime, COLD.every);
    frame(runtime);
    expect(lifeAt(runtime, 3, 2)).toBe(100 - COLD.lifeLoss);
    expect(lifeAt(runtime, 5, 5)).toBe(100);
    runtime.destroy();
  });

  it("ends each modifier with its own lifetime: cycles, source or never", () => {
    const duration = 2;
    const mark = (
      x: number,
      key: string,
      lifetime: Extract<
        NonNullable<LifecycleEffectsDefinition["onBirth"]>[number],
        { type: "modifier:add" }
      >["lifetime"],
    ) => ({
      type: "modifier:add" as const,
      target: { x, y: 0 },
      key,
      attribute: "degrees" as const,
      operation: "add" as const,
      value: 1,
      lifetime,
    });
    const runtime = createRuntime([
      {
        id: "test-marks",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onBirth: [
          mark(1, "timed", { type: "cycles", duration }),
          mark(2, "bound", { type: "while-source-alive" }),
          mark(3, "forever", { type: "permanent" }),
        ],
      },
    ]);
    runtime.addSystem(new ModifierExpirationSystem());
    const store = runtime.world.resources.get(ModifierStoreResource);
    const keys = () =>
      [2, 3, 4].flatMap((x) => store.getAt(x, 3).map(({ key }) => key));
    spawn(runtime, [
      {
        x: 1,
        y: 3,
        behaviors: [{ behaviorId: "test-marks", inheritanceRemaining: 0 }],
      },
    ]);

    const bornAt = 1;
    setCycle(runtime, bornAt);
    frame(runtime);
    expect(keys()).toEqual(["timed", "bound", "forever"]);

    // Le modificateur à durée vit jusqu'à son dernier cycle inclus.
    setCycle(runtime, bornAt + duration);
    frame(runtime);
    expect(keys()).toEqual(["timed", "bound", "forever"]);
    setCycle(runtime, bornAt + duration + 1);
    frame(runtime);
    expect(keys()).toEqual(["bound", "forever"]);

    const source = runtime.world.resources
      .get(CellSpatialResource)
      .getAt(1, 3, WIDTH)!;
    const commands = runtime.world.commands();
    runtime.world.resources
      .get(CellCommandGatewayResource)
      .despawn(runtime.world, commands, source);
    commands.flush();
    expect(keys()).toEqual(["forever"]);
    runtime.destroy();
  });

  it("shields a neighbouring cell with a modifier, for as long as it lasts", () => {
    const strike = 10;
    const duration = 2;
    const shieldOn = (
      target: { x: number; y: number },
      key: string,
      lifetime: { type: "cycles"; duration: number } | { type: "permanent" },
    ) => ({
      type: "modifier:add" as const,
      target,
      key,
      attribute: "damageResistance" as const,
      operation: "add" as const,
      value: 1,
      lifetime,
    });
    const runtime = createRuntime([
      {
        id: "test-warden",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onBirth: [
          shieldOn({ x: 1, y: 0 }, "timed", { type: "cycles", duration }),
          shieldOn({ x: 0, y: 1 }, "forever", { type: "permanent" }),
          // Case vide : un attribut de cellule n'a rien où se poser.
          shieldOn({ x: -1, y: 0 }, "nowhere", { type: "permanent" }),
        ],
        onCycle: {
          every: 1,
          effects: [
            { type: "damage", target: { x: 1, y: 0 }, amount: strike },
            { type: "damage", target: { x: 0, y: 1 }, amount: strike },
            { type: "damage", target: { x: 1, y: 1 }, amount: strike },
          ],
        },
      },
    ]);
    runtime.addSystem(new ModifierExpirationSystem());
    const store = runtime.world.resources.get(ModifierStoreResource);
    spawn(runtime, [
      {
        x: 2,
        y: 2,
        behaviors: [{ behaviorId: "test-warden", inheritanceRemaining: 0 }],
      },
      { x: 3, y: 2 },
      { x: 2, y: 3 },
      { x: 3, y: 3 },
    ]);
    const lives = () => [
      lifeAt(runtime, 3, 2),
      lifeAt(runtime, 2, 3),
      lifeAt(runtime, 3, 3),
    ];

    // Cycle de naissance : le coup part avant que les boucliers soient posés.
    const bornAt = 1;
    setCycle(runtime, bornAt);
    frame(runtime);
    expect(lives()).toEqual([100 - strike, 100 - strike, 100 - strike]);
    expect(store.size).toBe(2);
    expect(store.getAt(1, 2)).toEqual([]);

    // Tant que les boucliers tiennent, seule la cellule sans bouclier encaisse.
    for (let cycle = bornAt + 1; cycle <= bornAt + duration; cycle++) {
      setCycle(runtime, cycle);
      frame(runtime);
    }
    expect(lives()).toEqual([
      100 - strike,
      100 - strike,
      100 - strike * (1 + duration),
    ]);

    // Le bouclier à durée tombe ; le permanent reste.
    setCycle(runtime, bornAt + duration + 1);
    frame(runtime);
    expect(lives()).toEqual([
      100 - strike * 2,
      100 - strike,
      100 - strike * (2 + duration),
    ]);
    expect(store.size).toBe(1);
    runtime.destroy();
  });

  it("takes a cell's modifiers away with it, whoever placed them", () => {
    const runtime = createRuntime([
      {
        id: "test-blessing",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onBirth: [
          {
            type: "modifier:add",
            target: { x: 1, y: 0 },
            key: "vigour",
            attribute: "maximumLife",
            operation: "add",
            value: 50,
            lifetime: { type: "permanent" },
          },
          {
            type: "modifier:add",
            target: { x: 0, y: 1 },
            key: "bound-vigour",
            attribute: "maximumLife",
            operation: "add",
            value: 50,
          },
        ],
      },
    ]);
    const store = runtime.world.resources.get(ModifierStoreResource);
    const gateway = runtime.world.resources.get(CellCommandGatewayResource);
    const spatial = runtime.world.resources.get(CellSpatialResource);
    const despawnAt = (x: number, y: number) => {
      const commands = runtime.world.commands();
      gateway.despawn(runtime.world, commands, spatial.getAt(x, y, WIDTH)!);
      commands.flush();
    };
    spawn(runtime, [
      {
        x: 2,
        y: 2,
        behaviors: [{ behaviorId: "test-blessing", inheritanceRemaining: 0 }],
      },
      { x: 3, y: 2 },
      { x: 2, y: 3 },
    ]);
    setCycle(runtime, 1);
    frame(runtime);
    expect(store.snapshot().map(({ modifier }) => modifier.key)).toEqual([
      "vigour",
      "bound-vigour",
    ]);

    // La cellule bénie meurt : son modificateur permanent part avec elle.
    despawnAt(3, 2);
    expect(store.snapshot().map(({ modifier }) => modifier.key)).toEqual([
      "bound-vigour",
    ]);

    // La source meurt : celui qui dépendait de sa vie tombe aussi.
    despawnAt(2, 2);
    expect(store.size).toBe(0);
    runtime.destroy();
  });

  it("notes a change on a cell whenever one of its modifiers comes or goes", () => {
    const duration = 2;
    const vigour = (
      target: { x: number; y: number },
      key: string,
      lifetime:
        { type: "cycles"; duration: number } | { type: "while-source-alive" },
    ) => ({
      type: "modifier:add" as const,
      target,
      key,
      attribute: "maximumLife" as const,
      operation: "add" as const,
      value: 50,
      lifetime,
    });
    const runtime = createRuntime([
      {
        id: "test-vigour",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onBirth: [
          vigour({ x: 1, y: 0 }, "timed", { type: "cycles", duration }),
          vigour({ x: 0, y: 1 }, "bound", { type: "while-source-alive" }),
        ],
      },
    ]);
    runtime.addSystem(new ModifierExpirationSystem());
    // Ce que le rendu observe : les cellules dont la vie maximale a changé.
    const changes = runtime.world.resources.get(AttributeChangeLogResource);
    const redrawn = () =>
      changes
        .drain()
        .filter(({ attributes }) => attributes.has("maximumLife"))
        .map(({ entity }) => {
          const { x, y } = runtime.world.requireComponent(
            entity,
            GridPositionComponentType,
          );
          return `${x},${y}`;
        })
        .sort();
    spawn(runtime, [
      {
        x: 2,
        y: 2,
        behaviors: [{ behaviorId: "test-vigour", inheritanceRemaining: 0 }],
      },
      { x: 3, y: 2 },
      { x: 2, y: 3 },
    ]);
    redrawn();

    // Pose : les deux cellules qui reçoivent un modificateur.
    const bornAt = 1;
    setCycle(runtime, bornAt);
    frame(runtime);
    expect(redrawn()).toEqual(["2,3", "3,2"]);

    // Rien ne bouge tant que rien n'expire.
    setCycle(runtime, bornAt + duration);
    frame(runtime);
    expect(redrawn()).toEqual([]);

    // Échéance : seule la cellule dont le modificateur tombe.
    setCycle(runtime, bornAt + duration + 1);
    frame(runtime);
    expect(redrawn()).toEqual(["3,2"]);

    // Mort de la source : la cellule qu'elle soutenait.
    const commands = runtime.world.commands();
    runtime.world.resources
      .get(CellCommandGatewayResource)
      .despawn(
        runtime.world,
        commands,
        runtime.world.resources.get(CellSpatialResource).getAt(2, 2, WIDTH)!,
      );
    commands.flush();
    expect(redrawn()).toEqual(["2,3"]);
    runtime.destroy();
  });

  it("does not stack a modifier a cell places again at every cycle", () => {
    const runtime = createRuntime([
      {
        id: "test-chill",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onCycle: {
          every: 1,
          effects: [
            {
              type: "modifier:add",
              target: { x: 1, y: 0 },
              key: "chill",
              attribute: "degrees",
              operation: "add",
              value: -1,
              lifetime: { type: "permanent" },
            },
          ],
        },
      },
    ]);
    const store = runtime.world.resources.get(ModifierStoreResource);
    spawn(runtime, [
      {
        x: 2,
        y: 2,
        behaviors: [{ behaviorId: "test-chill", inheritanceRemaining: 0 }],
      },
    ]);

    for (const cycle of [1, 2, 3, 4]) {
      setCycle(runtime, cycle);
      frame(runtime);
    }

    // Reposé à chaque cycle par la même cellule : toujours un seul.
    expect(store.getAt(3, 2)).toHaveLength(1);
    runtime.destroy();
  });

  it("kills, with its death hooks, a cell whose maximum life falls to zero", () => {
    const runtime = createRuntime([
      {
        id: "test-wither",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onBirth: [
          {
            type: "modifier:add",
            target: { x: 1, y: 0 },
            key: "wither",
            attribute: "maximumLife",
            operation: "percent",
            value: -1,
            lifetime: { type: "permanent" },
          },
        ],
      },
      {
        id: "test-last-breath",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onDeath: [{ type: "damage", target: { x: 0, y: 1 }, amount: 30 }],
      },
    ]);
    spawn(runtime, [
      {
        x: 2,
        y: 2,
        behaviors: [{ behaviorId: "test-wither", inheritanceRemaining: 0 }],
      },
      {
        x: 3,
        y: 2,
        behaviors: [
          { behaviorId: "test-last-breath", inheritanceRemaining: 0 },
        ],
      },
      { x: 3, y: 3 },
    ]);

    // Le modificateur se pose en fin de phase : la vie tombe à zéro sans
    // qu'aucun coup ait été porté.
    frame(runtime);
    expect(lifeAt(runtime, 3, 2)).toBe(0);
    // La règle de mort la reprend, hooks de mort compris.
    frame(runtime);
    expect(lifeAt(runtime, 3, 2)).toBeNull();
    expect(lifeAt(runtime, 3, 3)).toBe(70);
    expect(lifeAt(runtime, 2, 2)).toBe(100);
    runtime.destroy();
  });

  it("settles life when the innate modifiers of a cell start acting", () => {
    const frail: BehaviorDefinition = {
      id: "test-frail",
      kind: "cell.modifiers",
      inheritableScore: 0,
      modifiers: [
        { attribute: "maximumLife", operation: "percent", value: -0.5 },
      ],
    };
    const carrying = [{ behaviorId: frail.id, inheritanceRemaining: 0 }];

    // Sans durée de pousse : adulte à la naissance.
    const adult = createRuntime([frail]);
    spawn(adult, [{ x: 2, y: 2, behaviors: carrying }]);
    frame(adult);
    expect(lifeAt(adult, 2, 2)).toBe(50);
    adult.destroy();

    // En pousse : ses modificateurs innés attendent sa taille adulte.
    const growthCycles = 2;
    const growing = createRuntime([frail], {
      ...NO_GROWTH_CYCLES,
      static: growthCycles,
    });
    spawn(growing, [{ x: 2, y: 2, behaviors: carrying }]);
    setCycle(growing, growthCycles - 1);
    frame(growing);
    expect(lifeAt(growing, 2, 2)).toBe(100);
    setCycle(growing, growthCycles);
    frame(growing);
    expect(lifeAt(growing, 2, 2)).toBe(50);
    growing.destroy();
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
