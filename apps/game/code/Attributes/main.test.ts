import { describe, expect, it } from "vitest";
import {
  LifeIdentityComponentType,
  LivingCellTag,
  ReproductionComponentType,
  VitalityComponentType,
} from "../Core/Contracts/Cell.contract";
import { World } from "../Core/ECS/World";
import {
  AttributeChangeLogResource,
  clearAttributes,
  InnateModifierSourceResource,
  installAttributeResources,
  ModifierStoreResource,
  type ActiveModifierRecord,
} from "./main";

const SHIELD: ActiveModifierRecord = {
  key: "shield",
  attribute: "maximumLife",
  operation: "add",
  value: 10,
  sourceLifeId: "source",
  sourceEssenceId: "static",
  sourceX: 0,
  sourceY: 0,
};

/** Modificateur de case : il change la météo ressentie à cet endroit. */
const WARMTH: ActiveModifierRecord = {
  ...SHIELD,
  key: "warmth",
  attribute: "degrees",
};

function setup() {
  const world = new World();
  installAttributeResources(world);
  // Aucun modificateur inné : le moteur ne connaît que ceux du magasin.
  world.resources.add(InnateModifierSourceResource, {
    createReader: () => () => [],
  });
  const spawn = (lifeId: string) => {
    const entity = world.createEntity();
    world.addTag(entity, LivingCellTag);
    world.addComponent(entity, LifeIdentityComponentType, { lifeId });
    world.addComponent(entity, VitalityComponentType, {
      life: 100,
      maximumLife: 100,
    });
    world.addComponent(entity, ReproductionComponentType, { points: 0 });
    return entity;
  };
  return { world, spawn, store: world.resources.get(ModifierStoreResource) };
}

describe("Attributes cleanup", () => {
  it("releases what a cell carried and what it sustained when it disappears", () => {
    const { world, spawn, store } = setup();
    const source = spawn("source");
    spawn("neighbour");
    store.addToCell("source", { ...SHIELD, key: "own" });
    store.addToCell("neighbour", SHIELD, { sourceLifeId: "source" });
    store.addAt(3, 3, WARMTH, { sourceLifeId: "source" });
    // Sans lien avec la vie de la source : il lui survit.
    store.addAt(4, 4, WARMTH);

    // Aucune feature ne demande le nettoyage : la disparition suffit.
    world.destroyEntity(source);

    expect(store.getForCell("source")).toEqual([]);
    expect(store.getForCell("neighbour")).toEqual([]);
    expect(store.getAt(3, 3)).toEqual([]);
    expect(store.getAt(4, 4)).toEqual([WARMTH]);
  });

  it("clears every modifier and pending change on demand", () => {
    const { world, spawn, store } = setup();
    const entity = spawn("cell");
    const log = world.resources.get(AttributeChangeLogResource);
    store.addAt(1, 1, WARMTH);
    store.addToCell("cell", SHIELD);
    log.mark(entity, "life");
    log.markDepleted(entity);

    clearAttributes(world);

    expect(store.size).toBe(0);
    expect(log.size).toBe(0);
    expect(log.depletedCount).toBe(0);
  });
});
