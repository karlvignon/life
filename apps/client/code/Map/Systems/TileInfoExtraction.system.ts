import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import {
  CellGridResource,
  CellRevisionResource,
  CellSpatialResource,
} from "../../Core/Contracts/Cell.contract";
import {
  type ActiveModifierEntry,
  createCellAttributeReader,
  ModifierStoreResource,
} from "../../Attributes/main";
import { essenceNameMessage } from "../../Core/I18n/content";
import { contentMessage, literal, type Message } from "../../Core/I18n/Message";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import { PickupsResource } from "../../Loots/main";
import { NEUTRAL_PLAYER_ID } from "@/shared/content/players";
import { runnerBuffer } from "@/shared/content/runners";
import {
  BehaviorCatalogResource,
  BehaviorSetComponentType,
  EssenceCatalogResource,
  EssenceRefComponentType,
  LifecycleStateComponentType,
} from "../../Plants/main";
import { LifeIdentityComponentType } from "../../Core/Contracts/Cell.contract";
import { OwnershipComponentType } from "../../Core/Contracts/Cell.contract";
import { HoveredGridCellResource } from "../Resources/HoveredGridCell.resource";
import { TileInfoExtractionResource } from "../Resources/TileInfoExtraction.resource";
import { packIndex } from "../Types/Grid.type";
import { captureProgressOf } from "../Utilities/CaptureProgress";
import type {
  TileInfoModifierView,
  TileInfoView,
} from "../Types/TileInfo.type";

/** Assemble les données d'infobulle de la case survolée. */
export class TileInfoExtractionSystem implements System {
  readonly name = "map.tile-info-extraction";
  readonly phase = SystemPhase.RenderExtraction;
  readonly reads = [
    HoveredGridCellResource,
    CellGridResource,
    CellSpatialResource,
    ModifierStoreResource,
    EssenceCatalogResource,
    CellRevisionResource,
    SimulationStepResource,
    OwnershipComponentType,
    // Capture en cours d'une cellule capturable, attente d'une tête de course.
    BehaviorCatalogResource,
    BehaviorSetComponentType,
    LifecycleStateComponentType,
    PickupsResource,
  ] as const;
  readonly writes = [TileInfoExtractionResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const target = world.resources.get(HoveredGridCellResource).position;
    const output = world.resources.get(TileInfoExtractionResource);
    const grid = world.resources.get(CellGridResource);
    const visible = target !== null && grid.contains(target.x, target.y);
    // Les modificateurs expirent avec le cycle sans toucher la révision Map.
    const sourceKey = visible
      ? [
          target.x,
          target.y,
          world.resources.get(CellRevisionResource).current,
          world.resources.get(SimulationStepResource).cycle,
          world.resources.tryGet(PickupsResource)?.revision,
        ].join(":")
      : "";
    if (sourceKey === output.sourceKey) return;

    output.sourceKey = sourceKey;
    output.view = visible ? extractTileInfo(world, target.x, target.y) : null;
    output.revision++;
  }
}

function extractTileInfo(world: World, x: number, y: number): TileInfoView {
  const grid = world.resources.get(CellGridResource);
  const essences = world.resources.get(EssenceCatalogResource);
  const store = world.resources.get(ModifierStoreResource);
  const index = packIndex(x, y, grid.width);
  const entity = world.resources.get(CellSpatialResource).getByIndex(index);
  // Une essence absente du catalogue n'a que son identifiant à montrer.
  const essenceNameOf = (essenceId: string): Message =>
    essences.has(essenceId)
      ? essenceNameMessage(essenceId, essences.get(essenceId).name)
      : literal(essenceId);
  const cycle = world.resources.get(SimulationStepResource).cycle;
  const viewOf = ({
    modifier,
    expiresAfterCycle,
  }: ActiveModifierEntry): TileInfoModifierView =>
    Object.freeze({
      name: contentMessage(`modifiers.${modifier.key}.name`, modifier.key),
      attribute: modifier.attribute,
      operation: modifier.operation,
      value: modifier.value,
      sourceName: essenceNameOf(modifier.sourceEssenceId),
      sourceX: modifier.sourceX,
      sourceY: modifier.sourceY,
      remainingCycles:
        expiresAfterCycle === null ? null : expiresAfterCycle - cycle + 1,
    });

  // Modificateurs de la case, puis ceux de la cellule qui l'occupe.
  const modifiers = store.entriesAt(x, y).map(viewOf);
  let cell: TileInfoView["cell"] = null;
  if (entity !== undefined) {
    const attributes = createCellAttributeReader(world);
    const { essenceId } = world.requireComponent(
      entity,
      EssenceRefComponentType,
    );
    const essence = essences.get(essenceId);
    const essenceName = essenceNameOf(essenceId);
    const { playerId } = world.requireComponent(entity, OwnershipComponentType);
    const behaviors = world.resources.get(BehaviorCatalogResource);
    const carried =
      world.getComponent(entity, BehaviorSetComponentType)?.behaviors ?? [];
    const lifecycle = world.getComponent(entity, LifecycleStateComponentType);
    cell = Object.freeze({
      essenceName,
      essenceColor: essence.color,
      life: attributes.current(entity, "life"),
      maximumLife: attributes.current(entity, "maximumLife"),
      playerId: playerId === NEUTRAL_PLAYER_ID ? null : playerId,
      capture: captureProgressOf(carried, (id) => behaviors.find(id)),
      runner: lifecycle
        ? runnerBuffer(
            carried,
            (id) => behaviors.find(id),
            lifecycle.bornAtCycle,
            cycle,
          )
        : null,
    });
    const identity = world.getComponent(entity, LifeIdentityComponentType);
    if (identity)
      modifiers.push(...store.entriesForCell(identity.lifeId).map(viewOf));
    // Un modificateur inné a pour auteur la cellule elle-même.
    for (const modifier of attributes.innateOf(entity)) {
      modifiers.push(
        Object.freeze({
          name: null,
          attribute: modifier.attribute,
          operation: modifier.operation,
          value: modifier.value,
          sourceName: essenceName,
          sourceX: x,
          sourceY: y,
          remainingCycles: null,
        }),
      );
    }
  }

  const pickups = world.resources.tryGet(PickupsResource);
  return Object.freeze({
    x,
    y,
    cell,
    pickup: pickups?.byIndex.get(index)?.kind ?? null,
    modifiers: Object.freeze(modifiers),
  });
}
