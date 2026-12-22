import { innateModifiers } from "../../Plants/Behaviors/Modifiers/InnateModifiers";
import type {
  BehaviorDefinition,
  CellModifiersBehaviorDefinition,
} from "@/shared/contracts/Behavior";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "../../Plants/Definitions/catalogs/builtinBehaviors";
import { NO_GROWTH_CYCLES } from "@/shared/contracts/Growth";
import { describe, expect, it } from "vitest";
import { resolveDamage } from "@/shared/contracts/Effect";
import { aggregateAttribute } from "@/shared/contracts/Modifier";
import {
  CellCommandGatewayResource,
  CellSpatialResource,
  type LivingCellData,
} from "../../Core/Contracts/Cell.contract";
import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import { GameRuntime } from "../../Core/Runtime/GameRuntime";
import { installMapResources } from "../../Map/Resources/installMapResources";
import { BehaviorCatalog, registerPlantsFeature } from "../../Plants/main";
import { installAttributeResources } from "../main";
import { ModifierStoreResource } from "../Resources/ModifierStore.resource";
import type { ActiveModifierRecord } from "../Types/ActiveModifier.type";
import { createCellAttributeReader } from "./CellAttributes";

// Le lecteur est vérifié avec la source réelle de modificateurs innés : les
// comportements `cell.modifiers` de Plants.
const WIDTH = 5;
const HIT = 10;

const reduction = (ratio: number): CellModifiersBehaviorDefinition => ({
  id: `reduction-${ratio}`,
  kind: "cell.modifiers",
  inheritableScore: 0,
  modifiers: [
    { attribute: "damageResistance", operation: "add", value: ratio },
  ],
});

const HALF = reduction(0.5);
const QUARTER = reduction(0.25);
const TOUGH: CellModifiersBehaviorDefinition = {
  id: "tough",
  kind: "cell.modifiers",
  inheritableScore: 0,
  modifiers: [
    { attribute: "maximumLife", operation: "add", value: 20 },
    { attribute: "maximumLife", operation: "percent", value: 0.5 },
  ],
};

function createRuntime(
  options: { growthCycles?: Record<string, number> } = {},
): GameRuntime {
  const runtime = new GameRuntime();
  installAttributeResources(runtime.world);
  installMapResources(runtime.world, WIDTH, WIDTH);
  registerPlantsFeature(runtime, {
    behaviorCatalog: new BehaviorCatalog([
      ...BUILTIN_BEHAVIOR_DEFINITIONS,
      HALF,
      QUARTER,
      TOUGH,
    ]),
    // Adulte à la naissance, sauf pour le test qui fixe une durée de pousse.
    balance: { growthCycles: options.growthCycles ?? NO_GROWTH_CYCLES },
  });
  return runtime;
}

function spawn(
  runtime: GameRuntime,
  cell: Partial<LivingCellData> & { x: number; y: number },
): EntityId {
  const commands = runtime.world.commands();
  runtime.world.resources
    .get(CellCommandGatewayResource)
    .spawn(runtime.world, commands, {
      essenceId: "static",
      life: 100,
      maximumLife: 100,
      reproductionPoints: 10,
      playerId: "p1",
      teamId: "blue",
      ...cell,
    });
  commands.flush();
  return runtime.world.resources
    .get(CellSpatialResource)
    .getAt(cell.x, cell.y, WIDTH)!;
}

const carrying = (...definitions: BehaviorDefinition[]) =>
  definitions.map(({ id }) => ({ behaviorId: id, inheritanceRemaining: 0 }));

// Un nom par modificateur : reposé sous le même nom, il se remplacerait.
const tileModifier = (
  modifier: Pick<ActiveModifierRecord, "attribute" | "operation" | "value">,
): ActiveModifierRecord => ({
  key: `${modifier.attribute}:${modifier.operation}:${modifier.value}`,
  sourceLifeId: "source",
  sourceEssenceId: "static",
  sourceX: 0,
  sourceY: 0,
  ...modifier,
});

/** Ce qu'un coup de HIT retire à la cellule, vu sa résistance courante. */
const hitOn = (
  attributes: ReturnType<typeof createCellAttributeReader>,
  entity: EntityId,
): number => resolveDamage(HIT, attributes.current(entity, "damageResistance"));

describe("createCellAttributeReader", () => {
  it("reads a base as it is stored when nothing modifies it", () => {
    const runtime = createRuntime();
    const entity = spawn(runtime, {
      x: 1,
      y: 1,
      life: 40,
      maximumLife: 80,
      reproductionPoints: 7,
    });
    const attributes = createCellAttributeReader(runtime.world);

    expect(attributes.current(entity, "life")).toBe(40);
    expect(attributes.current(entity, "maximumLife")).toBe(80);
    expect(attributes.current(entity, "reproductionPoints")).toBe(7);
    expect(attributes.current(entity, "seedRange")).toBe(0);
    expect(attributes.current(entity, "damageResistance")).toBe(0);
    expect(hitOn(attributes, entity)).toBe(HIT);
    expect(attributes.modifiersOf(entity, "damageResistance")).toEqual([]);
    // Une ressource ne reçoit aucun modificateur.
    expect(attributes.modifiersOf(entity, "life")).toEqual([]);
    runtime.destroy();
  });

  it("applies the innate modifiers of the cell and of its essence", () => {
    const runtime = createRuntime();
    const armoured = spawn(runtime, {
      x: 1,
      y: 1,
      behaviors: carrying(HALF, QUARTER, TOUGH),
    });
    const fixture = spawn(runtime, { x: 2, y: 1, essenceId: "fixture" });
    const attributes = createCellAttributeReader(runtime.world);

    expect(attributes.current(armoured, "damageResistance")).toBe(
      aggregateAttribute("damageResistance", 0, [
        ...innateModifiers([HALF, QUARTER]),
      ]),
    );
    expect(hitOn(attributes, armoured)).toBe(2.5);
    expect(attributes.current(armoured, "maximumLife")).toBe((100 + 20) * 1.5);
    expect(hitOn(attributes, fixture)).toBe(0);
    expect(attributes.modifiersOf(armoured, "damageResistance")).toHaveLength(
      2,
    );
    runtime.destroy();
  });

  it("keeps innate modifiers silent while the cell is growing", () => {
    const runtime = createRuntime({ growthCycles: { static: 2 } });
    runtime.world.resources.get(SimulationStepResource).cycle = 1;
    const entity = spawn(runtime, { x: 1, y: 1, behaviors: carrying(HALF) });

    expect(hitOn(createCellAttributeReader(runtime.world), entity)).toBe(HIT);

    // Le lecteur vaut pour un cycle : la cellule est adulte deux cycles après.
    runtime.world.resources.get(SimulationStepResource).cycle = 3;
    expect(hitOn(createCellAttributeReader(runtime.world), entity)).toBe(
      HIT / 2,
    );
    runtime.destroy();
  });

  it("reads tile attributes from the weather and the modifiers of the tile", () => {
    const runtime = createRuntime();
    runtime.addResource(WeatherSnapshotResource, {
      cycle: 1,
      season: "Winter",
      degrees: 20,
      windStrength: 8,
    });
    const store = runtime.world.resources.get(ModifierStoreResource);
    store.addAt(
      1,
      1,
      tileModifier({ attribute: "degrees", operation: "add", value: -2 }),
    );
    store.addAt(
      1,
      1,
      tileModifier({
        attribute: "windStrength",
        operation: "percent",
        value: 0.5,
      }),
    );
    const here = spawn(runtime, { x: 1, y: 1 });
    const elsewhere = spawn(runtime, { x: 3, y: 3 });
    const attributes = createCellAttributeReader(runtime.world);

    expect(attributes.current(here, "degrees")).toBe(18);
    expect(attributes.current(here, "windStrength")).toBe(12);
    expect(attributes.current(elsewhere, "degrees")).toBe(20);
    expect(attributes.currentAt(1, 1, "degrees")).toBe(18);
    expect(attributes.currentAt(0, 0, "windStrength")).toBe(8);
    expect(attributes.modifiersOf(here, "degrees")).toHaveLength(1);
    runtime.destroy();
  });

  it("gives the same tile value whatever the order the modifiers were added in", () => {
    const modifiers = [
      tileModifier({ attribute: "degrees", operation: "add", value: 4 }),
      tileModifier({ attribute: "degrees", operation: "percent", value: 0.5 }),
      tileModifier({ attribute: "degrees", operation: "add", value: -1 }),
    ];
    const read = (ordered: ActiveModifierRecord[]): number => {
      const runtime = createRuntime();
      runtime.addResource(WeatherSnapshotResource, {
        cycle: 1,
        season: "Winter",
        degrees: 10,
        windStrength: 0,
      });
      const store = runtime.world.resources.get(ModifierStoreResource);
      for (const modifier of ordered) store.addAt(2, 2, modifier);
      const value = createCellAttributeReader(runtime.world).currentAt(
        2,
        2,
        "degrees",
      );
      runtime.destroy();
      return value;
    };

    expect(read(modifiers)).toBe((10 + 4 - 1) * 1.5);
    expect(read([...modifiers].reverse())).toBe(read(modifiers));
  });
});
