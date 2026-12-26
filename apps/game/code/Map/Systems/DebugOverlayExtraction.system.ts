import {
  SelectedPlayerResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import {
  createCellAttributeReader,
  ModifierStoreResource,
} from "../../Attributes/main";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import { DevSettingsResource } from "../../Core/Contracts/DevSettings.contract";
import {
  createCellGrowthReader,
  effectiveReproductionPoints,
} from "../../Plants/main";
import { GridPositionComponentType } from "../../Core/Contracts/Cell.contract";
import { LivingCellTag } from "../../Core/Contracts/Cell.contract";
import { ReproductionComponentType } from "../../Core/Contracts/Cell.contract";
import { MapDebugOverlaysResource } from "../Resources/MapDebugOverlays.resource";
import type {
  ReproductibilityMapSnapshot,
  SeedRangeMapSnapshot,
} from "../Types/Render.type";
import { unpackIndex } from "../Types/Grid.type";
import { collectSeedRangeCoverage } from "../Utilities/SeedRange";
import {
  CellGridResource,
  CellRevisionResource,
  CellSpatialResource,
  OwnershipComponentType,
} from "../../Core/Contracts/Cell.contract";

/** Extrait les overlays de diagnostic activés dans les réglages de debug. */
export class DebugOverlayExtractionSystem implements System {
  readonly name = "map.debug-overlay-extraction";
  readonly phase = SystemPhase.RenderExtraction;
  readonly reads = [
    DevSettingsResource,
    CellRevisionResource,
    CellGridResource,
    SelectedPlayerResource,
    ModifierStoreResource,
    CellSpatialResource,
    GridPositionComponentType,
    LivingCellTag,
    OwnershipComponentType,
    TeamMembershipComponentType,
  ] as const;
  readonly writes = [MapDebugOverlaysResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const settings = world.resources.get(DevSettingsResource);
    const overlays = world.resources.get(MapDebugOverlaysResource);
    const teamId = settings.seedRangeMapEnabled ? selectedTeamId(world) : null;
    const grid = world.resources.get(CellGridResource);
    const sourceKey =
      settings.reproductibilityMapEnabled || teamId !== null
        ? [
            settings.reproductibilityMapEnabled,
            teamId,
            world.resources.get(CellRevisionResource).current,
            grid.width,
            grid.height,
          ].join(":")
        : "";
    if (sourceKey === overlays.sourceKey) return;

    overlays.sourceKey = sourceKey;
    overlays.reproductibility = settings.reproductibilityMapEnabled
      ? extractReproductibility(world)
      : null;
    overlays.seedRange =
      teamId === null ? null : extractSeedRange(world, teamId);
    overlays.revision++;
  }
}

function selectedTeamId(world: World): string | null {
  const selected = world.resources.tryGet(SelectedPlayerResource);
  if (!selected) return null;
  return (
    world.getComponent(selected.entity, TeamMembershipComponentType)?.teamId ??
    null
  );
}

function extractReproductibility(world: World): ReproductibilityMapSnapshot {
  const growthOf = createCellGrowthReader(world);
  const attributes = createCellAttributeReader(world);
  const livingCells = [];
  for (const [entity, , position] of world.query(
    LivingCellTag,
    GridPositionComponentType,
    ReproductionComponentType,
  )) {
    livingCells.push({
      x: position.x,
      y: position.y,
      score: effectiveReproductionPoints(
        growthOf(entity),
        attributes.current(entity, "reproductionPoints"),
      ),
    });
  }
  return { livingCells };
}

function extractSeedRange(world: World, teamId: string): SeedRangeMapSnapshot {
  const grid = world.resources.get(CellGridResource);
  const spatial = world.resources.get(CellSpatialResource);
  const coveredCells = [];
  for (const index of collectSeedRangeCoverage(world, teamId)) {
    if (spatial.hasCell(index)) continue;
    coveredCells.push(unpackIndex(index, grid.width));
  }
  return { coveredCells };
}
