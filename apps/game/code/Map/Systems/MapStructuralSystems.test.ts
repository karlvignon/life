import { describe, expect, it } from "vitest";
import {
  createEssenceCatalog,
  EssenceCatalogResource,
} from "../../Plants/main";
import { Scheduler } from "../../Core/ECS/Scheduler";
import { World } from "../../Core/ECS/World";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { GridPositionComponentType } from "../Components/GridPosition.component";
import { LivingCellComponentType } from "../Components/LivingCell.component";
import { OwnershipComponentType } from "../Components/Ownership.component";
import { GridResource } from "../Resources/Grid.resource";
import { MapChangeBufferResource } from "../Resources/MapChangeBuffer.resource";
import { MapCommandQueueResource } from "../Resources/MapCommandQueue.resource";
import { MapRevisionResource } from "../Resources/MapRevision.resource";
import { MapExtractionResource } from "../Resources/MapExtraction.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";
import { installMapResources } from "../Resources/installMapResources";
import {
  extractLivingCellSnapshot,
  queueSpawnLivingCell,
} from "../Storage/LivingCellStorage";
import type { LivingCellData } from "../Types/LivingCell.type";
import type { MapRenderUpdate } from "../Types/Render.type";
import { ClearMapSystem } from "./ClearMap.system";
import { DespawnCellSystem } from "./DespawnCell.system";
import { PlacementSystem } from "./Placement.system";
import { ResizeGridSystem } from "./ResizeGrid.system";
import { SpawnCellSystem } from "./SpawnCell.system";
import { MapExtractionSystem } from "./MapExtraction.system";
import {
  livingCellEntitiesByEssence,
  livingCellEntitiesByTeam,
  livingCellEntitiesInArea,
} from "../Storage/LivingCellQueries";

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
  behaviorIds: ["seed-range"],
};

function setup(width = 4, height = 4) {
  const world = new World();
  installMapResources(world, width, height);
  world.resources.add(EssenceCatalogResource, createEssenceCatalog());
  const scheduler = new Scheduler()
    .addSystem(new SpawnCellSystem())
    .addSystem(new DespawnCellSystem())
    .addSystem(new PlacementSystem())
    .addSystem(new ClearMapSystem())
    .addSystem(new ResizeGridSystem())
    .addSystem(new MapExtractionSystem());
  return {
    world,
    scheduler,
    queue: world.resources.get(MapCommandQueueResource),
  };
}

describe("Map sparse structural systems", () => {
  it("creates exactly one composed entity for a living cell", () => {
    const { world, scheduler, queue } = setup();
    const commandId = queue.enqueue({ kind: "spawn-cell", cell: CELL });

    scheduler.run(world);

    expect(queue.getResult(commandId)).toEqual({ accepted: true });
    const spatial = world.resources.get(SpatialIndexResource);
    expect(spatial.size).toBe(1);
    const entity = spatial.getAt(1, 1, 4)!;
    expect(world.hasComponent(entity, LivingCellComponentType)).toBe(true);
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
      behaviorIds: ["seed-range"],
    });
    expect(world.resources.get(MapRevisionResource).current).toBe(1);
    // Le tampon de changements est consommé par l'extraction de rendu.
    expect(world.resources.get(MapChangeBufferResource).size).toBe(0);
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

    expect(world.resources.get(SpatialIndexResource).size).toBe(0);
    expect([...world.query(LivingCellComponentType)]).toHaveLength(0);
  });

  it("rejects a complete placement when one cell conflicts", () => {
    const { world, scheduler, queue } = setup();
    queue.enqueue({ kind: "spawn-cell", cell: CELL });
    scheduler.run(world);
    const commandId = queue.enqueue({
      kind: "place-cells",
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

    scheduler.run(world);

    expect(queue.getResult(commandId)).toEqual({
      accepted: false,
      reason: "essence-conflict",
    });
    expect(world.resources.get(SpatialIndexResource).size).toBe(1);
    expect(
      world.resources.get(SpatialIndexResource).getAt(0, 0, 4),
    ).toBeUndefined();
  });

  it("updates ownership without replacing the entity or its life identity", () => {
    const { world, scheduler, queue } = setup();
    queue.enqueue({ kind: "spawn-cell", cell: CELL });
    scheduler.run(world);
    const entity = world.resources.get(SpatialIndexResource).getAt(1, 1, 4)!;
    const lifeId = extractLivingCellSnapshot(world, entity).lifeId;
    queue.enqueue({
      kind: "place-cells",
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

    scheduler.run(world);

    expect(world.resources.get(SpatialIndexResource).getAt(1, 1, 4)).toBe(
      entity,
    );
    expect(world.requireComponent(entity, OwnershipComponentType)).toEqual({
      playerId: "player:2",
      teamId: "team:red",
    });
    expect(extractLivingCellSnapshot(world, entity).lifeId).toBe(lifeId);
  });

  it("clears all living entities without materializing empty cells", () => {
    const { world, scheduler, queue } = setup();
    queue.enqueue({ kind: "spawn-cell", cell: CELL });
    queue.enqueue({ kind: "spawn-cell", cell: { ...CELL, x: 2, y: 2 } });
    scheduler.run(world);
    queue.enqueue({ kind: "clear-map" });

    scheduler.run(world);

    expect(world.resources.get(SpatialIndexResource).size).toBe(0);
    expect([...world.query(LivingCellComponentType)]).toHaveLength(0);
  });

  it("keeps entity identity while reindexing resize survivors", () => {
    const { world, scheduler, queue } = setup(5, 4);
    queue.enqueue({ kind: "spawn-cell", cell: CELL });
    queue.enqueue({ kind: "spawn-cell", cell: { ...CELL, x: 4, y: 3 } });
    scheduler.run(world);
    const survivor = world.resources.get(SpatialIndexResource).getAt(1, 1, 5)!;
    queue.enqueue({ kind: "resize-grid", width: 3, height: 3 });

    scheduler.run(world);

    expect(world.resources.get(GridResource)).toMatchObject({
      width: 3,
      height: 3,
    });
    expect(world.resources.get(SpatialIndexResource).getAt(1, 1, 3)).toBe(
      survivor,
    );
    expect(world.resources.get(SpatialIndexResource).size).toBe(1);
    expect(world.entities.exists(survivor)).toBe(true);
  });

  it("queries living entities by essence, team, and area", () => {
    const { world, scheduler, queue } = setup();
    queue.enqueue({ kind: "spawn-cell", cell: CELL });
    queue.enqueue({
      kind: "spawn-cell",
      cell: {
        ...CELL,
        x: 3,
        y: 3,
        essenceId: "mushroom",
        teamId: "team:red",
      },
    });
    scheduler.run(world);

    expect(livingCellEntitiesByEssence(world, "flora")).toHaveLength(1);
    expect(livingCellEntitiesByTeam(world, "team:red")).toHaveLength(1);
    expect(
      livingCellEntitiesInArea(world, { x: 0, y: 0, width: 2, height: 2 }),
    ).toHaveLength(1);
  });

  it("extracts a full visual update first, then only deltas", () => {
    const { world, scheduler, queue } = setup();
    const extraction = world.resources.get(MapExtractionResource);
    const floraColor = world.resources
      .get(EssenceCatalogResource)
      .get("flora").color;
    queue.enqueue({ kind: "spawn-cell", cell: CELL });
    scheduler.run(world);

    expect(extraction.pendingUpdate).toEqual({
      kind: "full",
      snapshot: {
        revision: 1,
        gridWidth: 4,
        gridHeight: 4,
        cellSize: 16,
        livingCells: [
          { x: 1, y: 1, alive: true, fillColor: floraColor, lifeRatio: 0.8 },
        ],
      },
    });

    // Le renderer consomme la mise à jour ; la suite arrive en delta.
    extraction.pendingUpdate = null;
    scheduler.run(world);
    expect(extraction.pendingUpdate).toBeNull();

    queue.enqueue({ kind: "despawn-cell", x: 1, y: 1 });
    queue.enqueue({ kind: "spawn-cell", cell: { ...CELL, x: 2, y: 0 } });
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
    });
    expect(delta?.changedCells).toContainEqual(
      expect.objectContaining({ x: 1, y: 1, alive: false }),
    );
    expect(world.resources.get(MapChangeBufferResource).size).toBe(0);
  });

  it("re-extracts the full grid after a resize", () => {
    const { world, scheduler, queue } = setup();
    const extraction = world.resources.get(MapExtractionResource);
    queue.enqueue({ kind: "spawn-cell", cell: CELL });
    scheduler.run(world);
    extraction.pendingUpdate = null;

    queue.enqueue({ kind: "resize-grid", width: 6, height: 5 });
    scheduler.run(world);

    expect(extraction.pendingUpdate).toMatchObject({
      kind: "full",
      snapshot: { gridWidth: 6, gridHeight: 5 },
    });
  });
});
