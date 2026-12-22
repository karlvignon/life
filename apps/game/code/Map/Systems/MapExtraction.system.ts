import {
  deadCellVisualState,
  lifeRatioOf,
  livingCellVisualState,
  mergeRenderDeltas,
} from "../Utilities/RenderState";
import {
  CellChangeLogResource,
  CellGridResource,
  CellRevisionResource,
  CellSpatialResource,
} from "../../Core/Contracts/Cell.contract";
import type { AttributeId } from "@/shared/contracts/Attribute";
import {
  AttributeChangeLogResource,
  type CellAttributeReader,
  createCellAttributeReader,
  ModifierStoreResource,
} from "../../Attributes/main";
import { TeamCatalogResource } from "../../Core/Contracts/Player.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import { DevSettingsResource } from "../../Core/Contracts/DevSettings.contract";
import {
  BehaviorCatalogResource,
  createCellGrowthReader,
  EssenceCatalogResource,
  EssenceRefComponentType,
} from "../../Plants/main";
import { GridPositionComponentType } from "../../Core/Contracts/Cell.contract";
import { LivingCellTag } from "../../Core/Contracts/Cell.contract";
import { OwnershipComponentType } from "../../Core/Contracts/Cell.contract";
import { VitalityComponentType } from "../../Core/Contracts/Cell.contract";
import { MapExtractionResource } from "../Resources/MapExtraction.resource";
import { MapViewportResource } from "../Resources/MapViewport.resource";
import type { CellVisualState } from "../Types/Render.type";

/** Attributs dont dépend l'apparence d'une cellule : sa jauge de vie. */
const DISPLAYED_ATTRIBUTES: ReadonlyArray<AttributeId> = [
  "life",
  "maximumLife",
];

type ColorOf = (essenceId: string, teamId: string) => number;
type GrowthOf = ReturnType<typeof createCellGrowthReader>;

/**
 * Traduit les changements du monde en mise à jour visuelle : un delta issu
 * du tampon de changements (naissances, morts, variations de vie), ou une
 * image complète quand la structure change (dimensions de grille, mode de
 * couleur). Ne fait rien si rien n'a changé.
 *
 * Le rendu observe le moteur d'attributs : une cellule dont la vie ou la vie
 * maximale vient de changer est redessinée, sans qu'aucune règle de jeu ait à
 * le demander.
 */
export class MapExtractionSystem implements System {
  readonly name = "map.render-extraction";
  readonly phase = SystemPhase.RenderExtraction;
  readonly reads = [
    CellGridResource,
    CellRevisionResource,
    CellSpatialResource,
    EssenceCatalogResource,
    // Vie maximale courante : modificateurs innés et actifs de la cellule.
    BehaviorCatalogResource,
    ModifierStoreResource,
    LivingCellTag,
    GridPositionComponentType,
    EssenceRefComponentType,
    OwnershipComponentType,
    VitalityComponentType,
    DevSettingsResource,
    MapViewportResource,
  ] as const;
  readonly writes = [
    MapExtractionResource,
    CellChangeLogResource,
    CellRevisionResource,
    AttributeChangeLogResource,
  ] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    observeAttributeChanges(world);
    const grid = world.resources.get(CellGridResource);
    const revision = world.resources.get(CellRevisionResource).current;
    const state = world.resources.get(MapExtractionResource);
    const teamColors =
      world.resources.tryGet(DevSettingsResource)?.teamColorsEnabled ?? false;
    const structureChanged =
      state.gridWidth !== grid.width ||
      state.gridHeight !== grid.height ||
      state.teamColors !== teamColors;
    if (!structureChanged && state.revision === revision) return;

    const changes = world.resources.get(CellChangeLogResource).drain();
    const colorOf = createColorResolver(world, teamColors);
    const growthOf = createCellGrowthReader(world);
    const attributes = createCellAttributeReader(world);

    if (structureChanged || state.pendingUpdate?.kind === "full") {
      state.pendingUpdate = {
        kind: "full",
        snapshot: {
          revision,
          gridWidth: grid.width,
          gridHeight: grid.height,
          cellSize: world.resources.get(MapViewportResource).cellSize,
          livingCells: extractLivingCells(world, colorOf, growthOf, attributes),
        },
      };
    } else if (changes.length > 0) {
      const spatial = world.resources.get(CellSpatialResource);
      // L'entité fait foi : un changement périmé ne ressuscite aucune case.
      const changedCells = changes.map(({ x, y, alive }) => {
        const entity = alive ? spatial.getAt(x, y, grid.width) : undefined;
        return entity === undefined
          ? deadCellVisualState(x, y)
          : cellVisualState(world, entity, x, y, colorOf, growthOf, attributes);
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

/**
 * Traduit les changements d'attributs en cases à redessiner. Une entité notée
 * peut avoir disparu depuis : sa mort a déjà signalé sa case.
 */
function observeAttributeChanges(world: World): void {
  const changes = world.resources.get(AttributeChangeLogResource).drain();
  if (changes.length === 0) return;
  const buffer = world.resources.get(CellChangeLogResource);
  let redraw = false;
  for (const { entity, attributes } of changes) {
    if (!DISPLAYED_ATTRIBUTES.some((attribute) => attributes.has(attribute))) {
      continue;
    }
    if (!world.entities.exists(entity)) continue;
    const position = world.getComponent(entity, GridPositionComponentType);
    const essence = world.getComponent(entity, EssenceRefComponentType);
    if (!position || !essence) continue;
    buffer.push({
      x: position.x,
      y: position.y,
      alive: true,
      essenceId: essence.essenceId,
    });
    redraw = true;
  }
  if (redraw) world.resources.get(CellRevisionResource).increment();
}

function extractLivingCells(
  world: World,
  colorOf: ColorOf,
  growthOf: GrowthOf,
  attributes: CellAttributeReader,
): CellVisualState[] {
  const cells: CellVisualState[] = [];
  for (const [entity, , position] of world.query(
    LivingCellTag,
    GridPositionComponentType,
  )) {
    cells.push(
      cellVisualState(
        world,
        entity,
        position.x,
        position.y,
        colorOf,
        growthOf,
        attributes,
      ),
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
  attributes: CellAttributeReader,
): CellVisualState {
  const { essenceId } = world.requireComponent(entity, EssenceRefComponentType);
  const { teamId } = world.requireComponent(entity, OwnershipComponentType);
  return livingCellVisualState(
    x,
    y,
    colorOf(essenceId, teamId),
    // Jauge sur la vie maximale courante, modificateurs appliqués.
    lifeRatioOf(
      attributes.current(entity, "life"),
      attributes.current(entity, "maximumLife"),
    ),
    growthOf(entity).ratio,
  );
}

function createColorResolver(world: World, teamColors: boolean): ColorOf {
  const essences = world.resources.get(EssenceCatalogResource);
  const teams = teamColors ? world.resources.tryGet(TeamCatalogResource) : null;
  return (essenceId, teamId) =>
    teams?.get(teamId)?.color ?? essences.get(essenceId).color;
}
