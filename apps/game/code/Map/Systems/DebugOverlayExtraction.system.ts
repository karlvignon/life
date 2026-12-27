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
import type { ReproductibilityMapSnapshot } from "../Types/Render.type";
import {
  CellGridResource,
  CellRevisionResource,
} from "../../Core/Contracts/Cell.contract";

/** Extrait les overlays de diagnostic activés dans les réglages de debug. */
export class DebugOverlayExtractionSystem implements System {
  readonly name = "map.debug-overlay-extraction";
  readonly phase = SystemPhase.RenderExtraction;
  readonly reads = [
    DevSettingsResource,
    CellRevisionResource,
    CellGridResource,
    ModifierStoreResource,
    GridPositionComponentType,
    LivingCellTag,
  ] as const;
  readonly writes = [MapDebugOverlaysResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const settings = world.resources.get(DevSettingsResource);
    const overlays = world.resources.get(MapDebugOverlaysResource);
    const grid = world.resources.get(CellGridResource);
    const sourceKey = settings.reproductibilityMapEnabled
      ? [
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
    overlays.revision++;
  }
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
