import { MapFacts, MapUiEvents } from "../Resources/MapEvents.resource";
import { describe, expect, it } from "vitest";
import {
  AttributeChangeLogResource,
  InnateModifierSourceResource,
  installAttributeResources,
} from "../../Attributes/main";
import {
  BehaviorCatalogResource,
  createBehaviorCatalog,
  createEssenceCatalog,
  EssenceCatalogResource,
  EssenceRefComponentType,
  PLANTS_INNATE_MODIFIER_SOURCE,
} from "../../Plants/main";
import {
  CellChangeLogResource,
  CellCommandGatewayResource,
  CellRevisionResource,
  CellSpatialResource,
} from "../../Core/Contracts/Cell.contract";
import { Scheduler } from "../../Core/ECS/Scheduler";
import { World } from "../../Core/ECS/World";
import { GridPositionComponentType } from "../../Core/Contracts/Cell.contract";
import { LivingCellTag } from "../../Core/Contracts/Cell.contract";
import { OwnershipComponentType } from "../../Core/Contracts/Cell.contract";
import { MapExtractionResource } from "../Resources/MapExtraction.resource";
import { installMapResources } from "../Resources/installMapResources";
import { validateLivingCellData } from "../Storage/LivingCellStorage";
import { queueSpawnLivingCell } from "../Storage/LivingCellStorage";
import { extractLivingCellSnapshot } from "../Testing/livingCellSnapshot";
import type { LivingCellData } from "../../Core/Contracts/Cell.contract";
import type { MapRenderUpdate } from "../Types/Render.type";
import { ClearMapSystem } from "./ClearMap.system";
import { placeCells } from "../Storage/CellPlacement";
import { MapExtractionSystem } from "./MapExtraction.system";

const CELL: LivingCellData = {
  x: 1,
  y: 1,
  essenceId: "flora",
  life: 80,
  maximumLife: 100,
  reproductionPoints: 7,
  playerId: "player:1",
  teamId: "team:blue",
  rotationDegrees: 90,
  behaviorIds: ["blind-seeding"],
};

function setup(width = 4, height = 4) {
  const world = new World();
  installAttributeResources(world);
  installMapResources(world, width, height);
  // L'extraction lit la vie maximale courante : il lui faut les catalogues.
  const behaviors = createBehaviorCatalog();
  world.resources.add(BehaviorCatalogResource, behaviors);
  world.resources.add(EssenceCatalogResource, createEssenceCatalog(behaviors));
  world.resources.add(
    InnateModifierSourceResource,
    PLANTS_INNATE_MODIFIER_SOURCE,
  );
  const scheduler = new Scheduler()
    .addSystem(new ClearMapSystem())
    .addSystem(new MapExtractionSystem());
  return { world, scheduler };
}

/** Fait naître une cellule par le chemin de production : le gateway. */
function spawnCell(world: World, cell: LivingCellData): void {
  const commands = world.commands();
  world.resources.get(CellCommandGatewayResource).spawn(world, commands, cell);
  commands.flush();
}

function despawnCellAt(world: World, x: number, y: number): void {
  const entity = world.resources.get(CellSpatialResource).getAt(x, y, 4)!;
  const commands = world.commands();
  world.resources
    .get(CellCommandGatewayResource)
    .despawn(world, commands, entity);
  commands.flush();
}

describe("Map sparse structural systems", () => {
  it("creates exactly one composed entity for a living cell", () => {
    const { world, scheduler } = setup();
    spawnCell(world, CELL);

    scheduler.run(world);

    const spatial = world.resources.get(CellSpatialResource);
    expect(spatial.size).toBe(1);
    const entity = spatial.getAt(1, 1, 4)!;
    expect(world.hasComponent(entity, LivingCellTag)).toBe(true);
    expect(world.requireComponent(entity, GridPositionComponentType)).toEqual({
      x: 1,
      y: 1,
    });
    expect(world.requireComponent(entity, EssenceRefComponentType)).toEqual({
      essenceId: "flora",
    });
    expect(extractLivingCellSnapshot(world, entity)).toMatchObject({
      entityId: entity,
      lifeId: "life:1",
      playerId: "player:1",
      behaviorIds: ["blind-seeding"],
    });
    expect(world.resources.get(CellRevisionResource).current).toBe(1);
    // Le tampon de changements est consommé par l'extraction de rendu.
    expect(world.resources.get(CellChangeLogResource).size).toBe(0);
    expect(
      world.resources.get(MapExtractionResource).pendingUpdate,
    ).toMatchObject({ kind: "full", snapshot: { revision: 1 } });
  });

  it("reserves the index before flush and rolls it back on discard", () => {
    const { world } = setup();
    const commands = world.commands();
    queueSpawnLivingCell(world, commands, CELL);
    expect(() => queueSpawnLivingCell(world, commands, CELL)).toThrow(
      /already occupied/,
    );

    commands.discard();

    expect(world.resources.get(CellSpatialResource).size).toBe(0);
    expect([...world.query(LivingCellTag)]).toHaveLength(0);
  });

  it("rejects a complete placement when one cell conflicts", () => {
    const { world, scheduler } = setup();
    spawnCell(world, CELL);
    scheduler.run(world);
    const commands = world.commands();
    const result = placeCells(world, commands, {
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
      template: {
        essenceId: "mushroom",
        life: CELL.life,
        maximumLife: CELL.maximumLife,
        reproductionPoints: CELL.reproductionPoints,
        playerId: CELL.playerId,
        teamId: CELL.teamId,
      },
    });

    commands.flush();

    expect(result).toEqual({
      accepted: false,
      reason: "essence-conflict",
    });
    expect(world.resources.get(CellSpatialResource).size).toBe(1);
    expect(
      world.resources.get(CellSpatialResource).getAt(0, 0, 4),
    ).toBeUndefined();
  });

  it("updates ownership without replacing the entity or its life identity", () => {
    const { world, scheduler } = setup();
    spawnCell(world, CELL);
    scheduler.run(world);
    const entity = world.resources.get(CellSpatialResource).getAt(1, 1, 4)!;
    const lifeId = extractLivingCellSnapshot(world, entity).lifeId;
    const commands = world.commands();
    placeCells(world, commands, {
      cells: [{ x: 1, y: 1 }],
      template: {
        essenceId: "flora",
        life: 100,
        maximumLife: 100,
        reproductionPoints: 10,
        playerId: "player:2",
        teamId: "team:red",
      },
    });
    commands.flush();

    expect(world.resources.get(CellSpatialResource).getAt(1, 1, 4)).toBe(
      entity,
    );
    expect(world.requireComponent(entity, OwnershipComponentType)).toEqual({
      playerId: "player:2",
      teamId: "team:red",
    });
    expect(extractLivingCellSnapshot(world, entity).lifeId).toBe(lifeId);
  });

  it("clears all living entities without materializing empty cells", () => {
    const { world, scheduler } = setup();
    spawnCell(world, CELL);
    spawnCell(world, { ...CELL, x: 2, y: 2 });
    scheduler.run(world);
    MapUiEvents.of(world).emit("map:clear", undefined);

    scheduler.run(world);

    expect(world.resources.get(CellSpatialResource).size).toBe(0);
    expect([...world.query(LivingCellTag)]).toHaveLength(0);
    expect(MapFacts.of(world).read("map:cleared")).toHaveLength(1);
  });

  it("extracts a full visual update first, then only deltas", () => {
    const { world, scheduler } = setup();
    const extraction = world.resources.get(MapExtractionResource);
    const floraColor = world.resources
      .get(EssenceCatalogResource)
      .get("flora").color;
    spawnCell(world, CELL);
    scheduler.run(world);

    expect(extraction.pendingUpdate).toEqual({
      kind: "full",
      snapshot: {
        revision: 1,
        gridWidth: 4,
        gridHeight: 4,
        cellSize: 16,
        livingCells: [
          {
            x: 1,
            y: 1,
            alive: true,
            fillColor: floraColor,
            lifeRatio: 0.8,
            growthRatio: 1,
          },
        ],
      },
    });

    // Le renderer consomme la mise à jour ; la suite arrive en delta.
    extraction.pendingUpdate = null;
    scheduler.run(world);
    expect(extraction.pendingUpdate).toBeNull();

    despawnCellAt(world, 1, 1);
    spawnCell(world, { ...CELL, x: 2, y: 0 });
    scheduler.run(world);

    const update = extraction.pendingUpdate as MapRenderUpdate | null;
    const delta = update?.kind === "delta" ? update.delta : null;
    expect(delta).not.toBeNull();
    expect(delta?.changedCells).toHaveLength(2);
    expect(delta?.changedCells).toContainEqual({
      x: 2,
      y: 0,
      alive: true,
      fillColor: floraColor,
      lifeRatio: 0.8,
      growthRatio: 1,
    });
    expect(delta?.changedCells).toContainEqual(
      expect.objectContaining({ x: 1, y: 1, alive: false }),
    );
    expect(world.resources.get(CellChangeLogResource).size).toBe(0);
  });

  it("redraws a cell whose displayed attributes changed, and only then", () => {
    const { world, scheduler } = setup();
    const extraction = world.resources.get(MapExtractionResource);
    const changes = world.resources.get(AttributeChangeLogResource);
    spawnCell(world, CELL);
    scheduler.run(world);
    extraction.pendingUpdate = null;
    const entity = world.resources
      .get(CellSpatialResource)
      .getAt(CELL.x, CELL.y, 4);
    if (entity === undefined) throw new Error("expected a cell");

    // La reproductibilité ne se dessine pas sur la carte.
    changes.mark(entity, "reproductionPoints");
    scheduler.run(world);
    expect(extraction.pendingUpdate).toBeNull();
    expect(changes.size).toBe(0);

    // Le rendu n'écrit rien : il relit la valeur courante de ce qui a changé.
    for (const attribute of ["life", "maximumLife"] as const) {
      changes.mark(entity, attribute);
      scheduler.run(world);
      const update = extraction.pendingUpdate as MapRenderUpdate | null;
      expect(update?.kind === "delta" ? update.delta.changedCells : []).toEqual(
        [expect.objectContaining({ x: CELL.x, y: CELL.y, alive: true })],
      );
      extraction.pendingUpdate = null;
    }
  });

  it("refuses to create a cell outside the bounds of its attributes", () => {
    const { world, scheduler } = setup();
    const refused: ReadonlyArray<Partial<LivingCellData>> = [
      { life: CELL.maximumLife + 1 },
      { life: -1 },
      { maximumLife: -1, life: -1 },
      { reproductionPoints: -1 },
    ];
    for (const overrides of refused) {
      expect(() => validateLivingCellData({ ...CELL, ...overrides })).toThrow(
        RangeError,
      );
    }
    expect(() =>
      validateLivingCellData({ ...CELL, life: CELL.maximumLife }),
    ).not.toThrow();

    // La naissance est refusée : aucune cellule ne naît hors bornes.
    expect(() =>
      spawnCell(world, { ...CELL, life: CELL.maximumLife + 1 }),
    ).toThrow(RangeError);
    scheduler.run(world);
    expect(world.resources.get(CellSpatialResource).size).toBe(0);
  });
});
