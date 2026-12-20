import { TeamCatalogResource } from "../../Core/Contracts/Player.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import { DevSettingsResource } from "../../Core/Runtime/RuntimeResources";
import { EssenceCatalogResource } from "../../Plants/Resources/EssenceCatalog.resource";
import { createCellGrowthReader } from "../../Plants/Utilities/CellGrowth";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { GridPositionComponentType } from "../Components/GridPosition.component";
import { LivingCellComponentType } from "../Components/LivingCell.component";
import { OwnershipComponentType } from "../Components/Ownership.component";
import { VitalityComponentType } from "../Components/Vitality.component";
import { GridResource } from "../Resources/Grid.resource";
import { MapChangeBufferResource } from "../Resources/MapChangeBuffer.resource";
import { MapExtractionResource } from "../Resources/MapExtraction.resource";
import { MapRevisionResource } from "../Resources/MapRevision.resource";
import { MapViewportResource } from "../Resources/MapViewport.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";
import {
  deadCellVisualState,
  lifeRatioOf,
  livingCellVisualState,
  mergeRenderDeltas,
  type CellVisualState,
} from "../Types/Render.type";

type ColorOf = (essenceId: string, teamId: string) => number;
type GrowthOf = ReturnType<typeof createCellGrowthReader>;

/**
 * Traduit les changements du monde en mise à jour visuelle : un delta issu
 * du tampon de changements (naissances, morts, variations de vie), ou une
 * image complète quand la structure change (dimensions de grille, mode de
 * couleur). Ne fait rien si rien n'a changé.
 */
export class MapExtractionSystem implements System {
  readonly name = "map.render-extraction";
  readonly phase = SystemPhase.RenderExtraction;
  readonly reads = [
    GridResource,
    MapRevisionResource,
    SpatialIndexResource,
    EssenceCatalogResource,
    LivingCellComponentType,
    GridPositionComponentType,
    EssenceRefComponentType,
    OwnershipComponentType,
    VitalityComponentType,
  ] as const;
  readonly writes = [MapExtractionResource, MapChangeBufferResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const grid = world.resources.get(GridResource);
    const revision = world.resources.get(MapRevisionResource).current;
    const state = world.resources.get(MapExtractionResource);
    const teamColors =
      world.resources.tryGet(DevSettingsResource)?.teamColorsEnabled ?? false;
    const structureChanged =
      state.gridWidth !== grid.width ||
      state.gridHeight !== grid.height ||
      state.teamColors !== teamColors;
    if (!structureChanged && state.revision === revision) return;

    const changes = world.resources.get(MapChangeBufferResource).drain();
    const colorOf = createColorResolver(world, teamColors);
    const growthOf = createCellGrowthReader(world);

    if (structureChanged || state.pendingUpdate?.kind === "full") {
      state.pendingUpdate = {
        kind: "full",
        snapshot: {
          revision,
          gridWidth: grid.width,
          gridHeight: grid.height,
          cellSize: world.resources.get(MapViewportResource).cellSize,
          livingCells: extractLivingCells(world, colorOf, growthOf),
        },
      };
    } else if (changes.length > 0) {
      const spatial = world.resources.get(SpatialIndexResource);
      // L'entité fait foi : un changement périmé ne ressuscite aucune case.
      const changedCells = changes.map(({ x, y, alive }) => {
        const entity = alive ? spatial.getAt(x, y, grid.width) : undefined;
        return entity === undefined
          ? deadCellVisualState(x, y)
          : cellVisualState(world, entity, x, y, colorOf, growthOf);
      });
      state.pendingUpdate = {
        kind: "delta",
        delta: mergeRenderDeltas(
          state.pendingUpdate?.kind === "delta"
            ? state.pendingUpdate.delta
            : null,
          { revision, changedCells },
        ),
      };
    }

    state.revision = revision;
    state.gridWidth = grid.width;
    state.gridHeight = grid.height;
    state.teamColors = teamColors;
  }
}

function extractLivingCells(
  world: World,
  colorOf: ColorOf,
  growthOf: GrowthOf,
): CellVisualState[] {
  const cells: CellVisualState[] = [];
  for (const [entity, , position] of world.query(
    LivingCellComponentType,
    GridPositionComponentType,
  )) {
    cells.push(
      cellVisualState(world, entity, position.x, position.y, colorOf, growthOf),
    );
  }
  return cells;
}

function cellVisualState(
  world: World,
  entity: EntityId,
  x: number,
  y: number,
  colorOf: ColorOf,
  growthOf: GrowthOf,
): CellVisualState {
  const { essenceId } = world.requireComponent(entity, EssenceRefComponentType);
  const { teamId } = world.requireComponent(entity, OwnershipComponentType);
  const vitality = world.requireComponent(entity, VitalityComponentType);
  return livingCellVisualState(
    x,
    y,
    colorOf(essenceId, teamId),
    lifeRatioOf(vitality.life, vitality.maximumLife),
    growthOf(entity).ratio,
  );
}

function createColorResolver(world: World, teamColors: boolean): ColorOf {
  const essences = world.resources.get(EssenceCatalogResource);
  const teams = teamColors ? world.resources.tryGet(TeamCatalogResource) : null;
  return (essenceId, teamId) =>
    teams?.get(teamId)?.color ?? essences.get(essenceId).color;
}
