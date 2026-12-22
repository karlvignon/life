import { describe, expect, it } from "vitest";
import {
  CellCommandGatewayResource,
  CellSpatialResource,
  LifeIdentityComponentType,
  type LivingCellData,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import { GameRuntime } from "../../Core/Runtime/GameRuntime";
import { installMapResources } from "../../Map/Resources/installMapResources";
import { registerPlantsFeature } from "../../Plants/main";
import { installAttributeResources } from "../main";
import { AttributeChangeLogResource } from "../Resources/AttributeChangeLog.resource";
import { ModifierStoreResource } from "../Resources/ModifierStore.resource";
import {
  createEffectApplier,
  type AttributeEffect,
  type EffectContext,
  type EffectSource,
} from "./EffectApplication";
import { expireModifiers, releaseCellModifiers } from "./ModifierRemovals";

const WIDTH = 5;

const SOURCE: EffectSource = {
  lifeId: "life:source",
  essenceId: "static",
  x: 0,
  y: 0,
};
const BY_SOURCE: EffectContext = { cause: "test", source: SOURCE };
const BY_OTHER: EffectContext = {
  cause: "test",
  source: { ...SOURCE, lifeId: "life:other" },
};
const BY_THE_WORLD: EffectContext = { cause: "test" };

function setup() {
  const runtime = new GameRuntime();
  installAttributeResources(runtime.world);
  installMapResources(runtime.world, WIDTH, WIDTH);
  registerPlantsFeature(runtime);
  const world = runtime.world;
  const commands = world.commands();

  const spawn = (cell: Partial<LivingCellData> = {}): EntityId => {
    const spawning = world.commands();
    world.resources.get(CellCommandGatewayResource).spawn(world, spawning, {
      x: 1,
      y: 1,
      essenceId: "static",
      life: 60,
      maximumLife: 100,
      reproductionPoints: 10,
      playerId: "p1",
      teamId: "blue",
      ...cell,
    });
    spawning.flush();
    return world.resources
      .get(CellSpatialResource)
      .getAt(cell.x ?? 1, cell.y ?? 1, WIDTH)!;
  };

  return {
    runtime,
    world,
    commands,
    spawn,
    effects: createEffectApplier(world, commands),
    store: world.resources.get(ModifierStoreResource),
    log: world.resources.get(AttributeChangeLogResource),
    /** La case de la cellule, et la cellule elle-même. */
    siteOf: (entity: EntityId, x = 1, y = 1) => ({ x, y, entity }),
    vitalityOf: (entity: EntityId) =>
      world.requireComponent(entity, VitalityComponentType),
    lifeIdOf: (entity: EntityId) =>
      world.requireComponent(entity, LifeIdentityComponentType).lifeId,
    setCycle: (cycle: number) => {
      world.resources.get(SimulationStepResource).cycle = cycle;
    },
  };
}

const maximumLife = (
  operation: "add" | "percent",
  value: number,
  lifetime?: Extract<AttributeEffect, { type: "modifier:add" }>["lifetime"],
): AttributeEffect => ({
  type: "modifier:add",
  key: "vigour",
  attribute: "maximumLife",
  operation,
  value,
  lifetime,
});

describe("createEffectApplier", () => {
  it("applies a hit and reports what it did, to whom and why", () => {
    const { runtime, spawn, effects, siteOf, vitalityOf } = setup();
    const entity = spawn();
    const effect: AttributeEffect = { type: "damage", amount: 15 };

    expect(effects.apply(effect, siteOf(entity), BY_SOURCE)).toEqual({
      effect,
      site: siteOf(entity),
      context: BY_SOURCE,
      applied: true,
      magnitude: 15,
      lethal: false,
    });
    expect(vitalityOf(entity).life).toBe(45);
    runtime.destroy();
  });

  it("reports a lethal hit and leaves the death to its caller", () => {
    const { runtime, world, spawn, effects, siteOf, vitalityOf } = setup();
    const entity = spawn();

    expect(
      effects.apply({ type: "damage", amount: 100 }, siteOf(entity), BY_SOURCE),
    ).toMatchObject({ applied: true, magnitude: 100, lethal: true });
    expect(vitalityOf(entity).life).toBe(0);
    expect(world.entities.exists(entity)).toBe(true);
    runtime.destroy();
  });

  it("changes nothing on an absorbed hit, an empty tile or outside the grid", () => {
    const { runtime, spawn, effects, siteOf, vitalityOf } = setup();
    const entity = spawn();
    const immune = spawn({ x: 3, y: 3, essenceId: "fixture" });
    const hit: AttributeEffect = { type: "damage", amount: 20 };

    expect(effects.apply(hit, siteOf(immune, 3, 3), BY_SOURCE)).toMatchObject({
      applied: false,
      magnitude: 0,
      lethal: false,
    });
    expect(effects.apply(hit, { x: 4, y: 4 }, BY_SOURCE).applied).toBe(false);
    expect(effects.apply(hit, siteOf(entity, -1, 0), BY_SOURCE).applied).toBe(
      false,
    );
    expect(vitalityOf(entity).life).toBe(60);
    runtime.destroy();
  });

  it("caps a heal and an added life at the maximum life", () => {
    const { runtime, spawn, effects, siteOf, vitalityOf } = setup();
    const entity = spawn();

    expect(
      effects.apply({ type: "heal", amount: 500 }, siteOf(entity), BY_SOURCE),
    ).toMatchObject({ applied: true, magnitude: 40 });
    // Déjà pleine : l'effet ne change rien, et le dit.
    expect(
      effects.apply(
        { type: "attribute:add", attribute: "life", value: 10 },
        siteOf(entity),
        BY_THE_WORLD,
      ),
    ).toMatchObject({ applied: false, magnitude: 0 });
    expect(vitalityOf(entity).life).toBe(100);
    runtime.destroy();
  });

  it("places a modifier at the end of the phase: on a tile, or on its cell", () => {
    const { runtime, commands, spawn, effects, store, siteOf, lifeIdOf } =
      setup();
    const entity = spawn();
    const shade: AttributeEffect = {
      type: "modifier:add",
      key: "shade",
      attribute: "degrees",
      operation: "add",
      value: -2,
    };

    // Attribut de case : la case suffit, même vide.
    expect(effects.apply(shade, { x: 2, y: 2 }, BY_SOURCE).applied).toBe(true);
    // Attribut de cellule : sans cellule, rien à modifier.
    expect(
      effects.apply(maximumLife("add", 20), { x: 2, y: 2 }, BY_SOURCE).applied,
    ).toBe(false);
    expect(
      effects.apply(maximumLife("add", 20), siteOf(entity), BY_SOURCE).applied,
    ).toBe(true);
    expect(store.size).toBe(0);

    commands.flush();
    expect(store.getAt(2, 2)).toEqual([
      {
        key: "shade",
        attribute: "degrees",
        operation: "add",
        value: -2,
        sourceLifeId: SOURCE.lifeId,
        sourceEssenceId: SOURCE.essenceId,
        sourceX: SOURCE.x,
        sourceY: SOURCE.y,
      },
    ]);
    expect(store.getForCell(lifeIdOf(entity))).toHaveLength(1);
    runtime.destroy();
  });

  it("refuses a modifier nobody placed", () => {
    const { runtime, spawn, effects, siteOf } = setup();
    const entity = spawn();

    expect(() =>
      effects.apply(maximumLife("add", 20), siteOf(entity), BY_THE_WORLD),
    ).toThrow("needs the cell that places it");
    runtime.destroy();
  });

  it("never stacks a modifier with itself: placed again, it restarts its duration", () => {
    const {
      runtime,
      commands,
      spawn,
      effects,
      store,
      siteOf,
      lifeIdOf,
      setCycle,
    } = setup();
    const entity = spawn();
    const timed = maximumLife("add", 20, { type: "cycles", duration: 2 });
    const entries = () => store.entriesForCell(lifeIdOf(entity));

    const placeAt = (cycle: number): void => {
      setCycle(cycle);
      effects.apply(timed, siteOf(entity), BY_SOURCE);
      commands.flush();
    };

    placeAt(1);
    expect(entries()).toMatchObject([{ expiresAfterCycle: 3 }]);
    placeAt(3);
    expect(entries()).toMatchObject([{ expiresAfterCycle: 5 }]);

    // Une autre source se cumule avec la première.
    effects.apply(timed, siteOf(entity), BY_OTHER);
    commands.flush();
    expect(entries()).toHaveLength(2);
    runtime.destroy();
  });

  it("takes life back when a modifier lowers the maximum life, for good", () => {
    const { runtime, commands, spawn, effects, siteOf, vitalityOf } = setup();
    const entity = spawn({ life: 90 });

    effects.apply(maximumLife("percent", -0.5), siteOf(entity), BY_SOURCE);
    // Posé en fin de phase : rien n'a encore bougé.
    expect(vitalityOf(entity).life).toBe(90);
    commands.flush();
    expect(vitalityOf(entity).life).toBe(50);

    // Le retirer rend la vie maximale, pas la vie perdue.
    effects.apply(
      { type: "modifier:remove", key: "vigour" },
      siteOf(entity),
      BY_SOURCE,
    );
    commands.flush();
    expect(vitalityOf(entity)).toEqual({ life: 50, maximumLife: 100 });
    runtime.destroy();
  });

  it("removes only the modifiers of its source unless told otherwise", () => {
    const { runtime, commands, effects, store } = setup();
    const site = { x: 2, y: 2 };
    const shade: AttributeEffect = {
      type: "modifier:add",
      key: "shade",
      attribute: "degrees",
      operation: "add",
      value: -2,
      lifetime: { type: "permanent" },
    };
    effects.apply(shade, site, BY_SOURCE);
    effects.apply(shade, site, BY_OTHER);
    commands.flush();
    expect(store.getAt(2, 2)).toHaveLength(2);

    effects.apply({ type: "modifier:remove", key: "shade" }, site, BY_SOURCE);
    commands.flush();
    expect(store.getAt(2, 2).map(({ sourceLifeId }) => sourceLifeId)).toEqual([
      BY_OTHER.source!.lifeId,
    ]);

    effects.apply(
      { type: "modifier:remove", key: "shade", source: "any" },
      site,
      BY_THE_WORLD,
    );
    commands.flush();
    expect(store.getAt(2, 2)).toEqual([]);
    runtime.destroy();
  });

  it("settles the cells a dying source was sustaining", () => {
    const {
      runtime,
      world,
      commands,
      spawn,
      effects,
      log,
      siteOf,
      vitalityOf,
    } = setup();
    const entity = spawn({ life: 100 });
    effects.apply(maximumLife("add", 50), siteOf(entity), BY_SOURCE);
    commands.flush();
    effects.apply({ type: "heal", amount: 500 }, siteOf(entity), BY_SOURCE);
    expect(vitalityOf(entity).life).toBe(150);
    log.clear();

    releaseCellModifiers(world, SOURCE.lifeId);

    expect(vitalityOf(entity).life).toBe(100);
    expect(log.drain()).toEqual([
      { entity, attributes: new Set(["maximumLife", "life"]) },
    ]);
    runtime.destroy();
  });

  it("settles a cell when the modifier that raised its maximum life expires", () => {
    const {
      runtime,
      world,
      commands,
      spawn,
      effects,
      siteOf,
      vitalityOf,
      setCycle,
    } = setup();
    setCycle(1);
    const entity = spawn({ life: 100 });
    effects.apply(
      maximumLife("add", 50, { type: "cycles", duration: 2 }),
      siteOf(entity),
      BY_SOURCE,
    );
    commands.flush();
    effects.apply({ type: "heal", amount: 500 }, siteOf(entity), BY_SOURCE);

    // Dernier cycle où il agit : rien ne tombe.
    expireModifiers(world, 3);
    expect(vitalityOf(entity).life).toBe(150);
    expireModifiers(world, 4);
    expect(vitalityOf(entity).life).toBe(100);
    runtime.destroy();
  });

  it("notes as depleted a cell an invariant left without life", () => {
    const { runtime, commands, spawn, effects, log, siteOf, vitalityOf } =
      setup();
    const entity = spawn();

    const outcome = effects.apply(
      maximumLife("percent", -1),
      siteOf(entity),
      BY_SOURCE,
    );
    // Aucun coup n'a été porté : l'effet lui-même n'est pas mortel.
    expect(outcome.lethal).toBe(false);
    commands.flush();

    expect(vitalityOf(entity).life).toBe(0);
    // Un signal périmé (cellule encore en vie) n'est pas rendu.
    log.markDepleted(spawn({ x: 0, y: 0 }));
    expect(effects.takeDepleted()).toEqual([entity]);
    expect(effects.takeDepleted()).toEqual([]);
    runtime.destroy();
  });
});
