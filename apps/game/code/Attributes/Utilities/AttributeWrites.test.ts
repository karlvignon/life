import type { CellModifiersBehaviorDefinition } from "@/shared/contracts/Behavior";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "../../Plants/Definitions/catalogs/builtinBehaviors";
import { describe, expect, it } from "vitest";
import { ATTRIBUTES } from "@/shared/contracts/Attribute";
import {
  CellCommandGatewayResource,
  CellSpatialResource,
  LifeIdentityComponentType,
  type LivingCellData,
  ReproductionComponentType,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import { GameRuntime } from "../../Core/Runtime/GameRuntime";
import { installMapResources } from "../../Map/Resources/installMapResources";
import { BehaviorCatalog, registerPlantsFeature } from "../../Plants/main";
import { installAttributeResources } from "../main";
import { AttributeChangeLogResource } from "../Resources/AttributeChangeLog.resource";
import { ModifierStoreResource } from "../Resources/ModifierStore.resource";
import { createCellAttributeWriter } from "./AttributeWrites";

const WIDTH = 5;

const HALF_ARMOUR: CellModifiersBehaviorDefinition = {
  id: "half-armour",
  kind: "cell.modifiers",
  inheritableScore: 0,
  modifiers: [{ attribute: "damageResistance", operation: "add", value: 0.5 }],
};
const VIGOUR: CellModifiersBehaviorDefinition = {
  id: "vigour",
  kind: "cell.modifiers",
  inheritableScore: 0,
  modifiers: [{ attribute: "maximumLife", operation: "add", value: 20 }],
};

function createRuntime(): GameRuntime {
  const runtime = new GameRuntime();
  installAttributeResources(runtime.world);
  installMapResources(runtime.world, WIDTH, WIDTH);
  registerPlantsFeature(runtime, {
    behaviorCatalog: new BehaviorCatalog([
      ...BUILTIN_BEHAVIOR_DEFINITIONS,
      HALF_ARMOUR,
      VIGOUR,
    ]),
  });
  return runtime;
}

function spawn(
  runtime: GameRuntime,
  cell: Partial<LivingCellData> = {},
  ...carried: CellModifiersBehaviorDefinition[]
): EntityId {
  const commands = runtime.world.commands();
  runtime.world.resources
    .get(CellCommandGatewayResource)
    .spawn(runtime.world, commands, {
      x: 1,
      y: 1,
      essenceId: "static",
      life: 60,
      maximumLife: 100,
      reproductionPoints: 10,
      playerId: "p1",
      teamId: "blue",
      behaviors: carried.map(({ id }) => ({
        behaviorId: id,
        inheritanceRemaining: 0,
      })),
      ...cell,
    });
  commands.flush();
  return runtime.world.resources
    .get(CellSpatialResource)
    .getAt(cell.x ?? 1, cell.y ?? 1, WIDTH)!;
}

const lifeOf = (runtime: GameRuntime, entity: EntityId) =>
  runtime.world.requireComponent(entity, VitalityComponentType).life;

describe("createCellAttributeWriter", () => {
  it("removes the full hit from an unprotected cell", () => {
    const runtime = createRuntime();
    const entity = spawn(runtime);
    const writer = createCellAttributeWriter(runtime.world);

    expect(writer.applyDamage(entity, 15)).toBe(15);
    expect(lifeOf(runtime, entity)).toBe(45);
    // La vie ne descend pas sous zéro : la mort est décidée par l'appelant.
    expect(writer.applyDamage(entity, 100)).toBe(100);
    expect(lifeOf(runtime, entity)).toBe(0);
    runtime.destroy();
  });

  it("passes a hit through the damage reductions of the cell", () => {
    const runtime = createRuntime();
    const armoured = spawn(runtime, {}, HALF_ARMOUR);
    const immune = spawn(runtime, { x: 3, y: 3, essenceId: "fixture" });
    const writer = createCellAttributeWriter(runtime.world);

    expect(writer.applyDamage(armoured, 20)).toBe(10);
    expect(lifeOf(runtime, armoured)).toBe(50);
    expect(writer.applyDamage(immune, 20)).toBe(0);
    expect(lifeOf(runtime, immune)).toBe(60);
    runtime.destroy();
  });

  it("never turns a negative hit into a heal", () => {
    const runtime = createRuntime();
    const entity = spawn(runtime);

    expect(
      createCellAttributeWriter(runtime.world).applyDamage(entity, -30),
    ).toBe(0);
    expect(lifeOf(runtime, entity)).toBe(60);
    runtime.destroy();
  });

  it("heals up to the maximum life, modifiers included", () => {
    const runtime = createRuntime();
    const plain = spawn(runtime);
    const vigorous = spawn(runtime, { x: 3, y: 3 }, VIGOUR);
    const writer = createCellAttributeWriter(runtime.world);

    expect(writer.applyHeal(plain, 25)).toBe(25);
    expect(writer.applyHeal(plain, 25)).toBe(15);
    expect(lifeOf(runtime, plain)).toBe(100);
    expect(writer.applyHeal(plain, 25)).toBe(0);

    expect(writer.applyHeal(vigorous, 500)).toBe(60);
    expect(lifeOf(runtime, vigorous)).toBe(120);
    runtime.destroy();
  });

  it("never lets life exceed the maximum life, whatever adds to it", () => {
    const runtime = createRuntime();
    const entity = spawn(runtime);
    const writer = createCellAttributeWriter(runtime.world);

    // 60 + 70 dépasserait 100 : seuls 40 sont ajoutés.
    expect(writer.addToBase(entity, "life", 70)).toBe(40);
    expect(lifeOf(runtime, entity)).toBe(100);
    expect(writer.applyHeal(entity, 5)).toBe(0);
    expect(lifeOf(runtime, entity)).toBe(100);
    runtime.destroy();
  });

  it("takes life back when the maximum life drops below it", () => {
    const runtime = createRuntime();
    const entity = spawn(runtime, { life: 90 });
    const writer = createCellAttributeWriter(runtime.world);

    expect(writer.addToBase(entity, "maximumLife", -30)).toBe(-30);
    expect(
      runtime.world.requireComponent(entity, VitalityComponentType),
    ).toEqual({ life: 70, maximumLife: 70 });
    // Remonter la vie maximale ne rend pas la vie perdue.
    writer.addToBase(entity, "maximumLife", 30);
    expect(lifeOf(runtime, entity)).toBe(70);
    runtime.destroy();
  });

  it("settles life after a modifier lowered the maximum life", () => {
    const runtime = createRuntime();
    const entity = spawn(runtime, { life: 90 });
    const lifeId = runtime.world.requireComponent(
      entity,
      LifeIdentityComponentType,
    ).lifeId;
    runtime.world.resources.get(ModifierStoreResource).addToCell(lifeId, {
      key: "frailty",
      attribute: "maximumLife",
      operation: "percent",
      value: -0.5,
      sourceLifeId: "source",
      sourceEssenceId: "static",
      sourceX: 0,
      sourceY: 0,
    });
    const writer = createCellAttributeWriter(runtime.world);

    expect(writer.settle(entity)).toBe(40);
    expect(lifeOf(runtime, entity)).toBe(50);
    // Déjà dans ses bornes : rien à retirer.
    expect(writer.settle(entity)).toBe(0);
    runtime.destroy();
  });

  it("keeps every stored base inside the bounds of its attribute", () => {
    const runtime = createRuntime();
    const entity = spawn(runtime);
    const writer = createCellAttributeWriter(runtime.world);

    expect(writer.addToBase(entity, "reproductionPoints", -4)).toBe(-4);
    expect(writer.addToBase(entity, "reproductionPoints", -40)).toBe(-6);
    expect(
      runtime.world.requireComponent(entity, ReproductionComponentType).points,
    ).toBe(ATTRIBUTES.reproductionPoints.minimum);

    expect(writer.addToBase(entity, "maximumLife", -500)).toBe(-100);
    expect(
      runtime.world.requireComponent(entity, VitalityComponentType),
    ).toEqual({ life: 0, maximumLife: ATTRIBUTES.maximumLife.minimum });
    runtime.destroy();
  });

  it("notes what changed, and the cells an invariant left without life", () => {
    const runtime = createRuntime();
    const hit = spawn(runtime);
    const untouched = spawn(runtime, { x: 3, y: 3, essenceId: "fixture" });
    const drained = spawn(runtime, { x: 2, y: 2 });
    const log = runtime.world.resources.get(AttributeChangeLogResource);
    const writer = createCellAttributeWriter(runtime.world);
    log.clear();

    writer.applyDamage(hit, 10);
    writer.addToBase(hit, "reproductionPoints", 2);
    // Coup absorbé : rien n'a changé, rien n'est noté.
    writer.applyDamage(untouched, 10);
    writer.addToBase(drained, "maximumLife", -100);

    expect(log.depletedCount).toBe(1);
    expect(log.takeDepleted()).toEqual([drained]);
    const changes = new Map(
      log.drain().map(({ entity, attributes }) => [entity, [...attributes]]),
    );
    expect(changes.get(hit)).toEqual(["life", "reproductionPoints"]);
    expect(changes.has(untouched)).toBe(false);
    expect(changes.get(drained)).toEqual(["maximumLife", "life"]);
    expect(log.size).toBe(0);
    runtime.destroy();
  });
});
