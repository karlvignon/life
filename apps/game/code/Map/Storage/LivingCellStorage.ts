import type { CommandBuffer } from "../../Core/ECS/CommandBuffer";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import {
  BehaviorSetComponentType,
  createBehaviorSet,
  createBehaviorSetFromIds,
} from "../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import {
  GridPositionComponentType,
  type GridPositionComponent,
} from "../Components/GridPosition.component";
import { LifeIdentityComponentType } from "../Components/LifeIdentity.component";
import { LivingCellComponentType } from "../Components/LivingCell.component";
import { OwnershipComponentType } from "../Components/Ownership.component";
import { ReproductionComponentType } from "../Components/Reproduction.component";
import { RotationComponentType } from "../Components/Rotation.component";
import { VitalityComponentType } from "../Components/Vitality.component";
import type {
  LivingCellData,
  LivingCellSnapshot,
} from "../Types/LivingCell.type";
import { packIndex } from "../Types/Grid.type";
import { GridResource } from "../Resources/Grid.resource";
import { LifeIdSequenceResource } from "../Resources/LifeIdSequence.resource";
import { MapChangeBufferResource } from "../Resources/MapChangeBuffer.resource";
import { MapRevisionResource } from "../Resources/MapRevision.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";
import { ModifierIndexResource } from "../Resources/ModifierIndex.resource";
import { LifecycleStateComponentType } from "../../Plants/Components/LifecycleStateComponent";
import { SimulationCycleResource } from "../../Core/Contracts/Cell.contract";

export function queueSpawnLivingCell(
  world: World,
  commands: CommandBuffer,
  input: LivingCellData,
): EntityId {
  validateLivingCellData(input);
  const grid = world.resources.get(GridResource);
  if (!grid.contains(input.x, input.y)) {
    throw new RangeError(`Cell (${input.x},${input.y}) is outside the grid`);
  }

  const index = packIndex(input.x, input.y, grid.width);
  const spatial = world.resources.get(SpatialIndexResource);
  if (spatial.hasCell(index)) {
    throw new Error(`Cell (${input.x},${input.y}) is already occupied`);
  }

  const lifeIds = world.resources.get(LifeIdSequenceResource);
  const lifeId = input.lifeId ?? lifeIds.next();
  if (input.lifeId) lifeIds.observe(input.lifeId);

  const entity = commands.createEntity();
  commands.stageResourceMutation(
    () => spatial.bind(index, entity),
    () => spatial.unbindEntity(entity),
  );
  commands
    .addComponent(
      entity,
      LivingCellComponentType,
      Object.freeze({ alive: true }),
    )
    .addComponent(
      entity,
      GridPositionComponentType,
      Object.freeze({ x: input.x, y: input.y }),
    )
    .addComponent(
      entity,
      EssenceRefComponentType,
      Object.freeze({ essenceId: input.essenceId }),
    )
    .addComponent(entity, VitalityComponentType, {
      life: input.life,
      maximumLife: input.maximumLife,
    })
    .addComponent(entity, ReproductionComponentType, {
      points: input.reproductionPoints,
    })
    .addComponent(
      entity,
      OwnershipComponentType,
      Object.freeze({ playerId: input.playerId, teamId: input.teamId }),
    )
    .addComponent(
      entity,
      RotationComponentType,
      Object.freeze({ degrees: input.rotationDegrees ?? 0 }),
    )
    .addComponent(
      entity,
      BehaviorSetComponentType,
      input.behaviors
        ? createBehaviorSet(input.behaviors)
        : createBehaviorSetFromIds(input.behaviorIds ?? []),
    )
    .addComponent(entity, LifeIdentityComponentType, Object.freeze({ lifeId }))
    .addComponent(
      entity,
      LifecycleStateComponentType,
      Object.freeze({
        bornAtCycle:
          world.resources.tryGet(SimulationCycleResource)?.current ?? 0,
        events: Object.freeze([
          Object.freeze({
            type: "CellBorn" as const,
            cycle:
              world.resources.tryGet(SimulationCycleResource)?.current ?? 0,
            cause: input.lifecycleCause ?? "placement",
          }),
        ]),
      }),
    )
    .defer(() => {
      world.resources.get(MapChangeBufferResource).push({
        x: input.x,
        y: input.y,
        alive: true,
        essenceId: input.essenceId,
      });
      world.resources.get(MapRevisionResource).increment();
    });
  return entity;
}

export function queueDespawnLivingCell(
  world: World,
  commands: CommandBuffer,
  entity: EntityId,
): boolean {
  if (!world.entities.exists(entity)) return false;
  const position = world.getComponent(entity, GridPositionComponentType);
  const identity = world.getComponent(entity, LifeIdentityComponentType);
  if (!position || !world.hasComponent(entity, LivingCellComponentType))
    return false;
  const spatial = world.resources.get(SpatialIndexResource);
  const index = spatial.getIndex(entity);
  if (index === undefined) {
    throw new Error(
      `Living entity ${entity} is missing from the spatial index`,
    );
  }
  commands.stageResourceMutation(
    () => spatial.unbindEntity(entity),
    () => spatial.bind(index, entity),
  );
  commands.destroyEntity(entity).defer(() => {
    if (identity) {
      world.resources.get(ModifierIndexResource).removeSource(identity.lifeId);
    }
    world.resources.get(MapChangeBufferResource).push({
      x: position.x,
      y: position.y,
      alive: false,
      essenceId: null,
    });
    world.resources.get(MapRevisionResource).increment();
  });
  return true;
}

export function extractLivingCellSnapshot(
  world: World,
  entity: EntityId,
): Readonly<LivingCellSnapshot> {
  const position = world.requireComponent(entity, GridPositionComponentType);
  const essence = world.requireComponent(entity, EssenceRefComponentType);
  const vitality = world.requireComponent(entity, VitalityComponentType);
  const reproduction = world.requireComponent(
    entity,
    ReproductionComponentType,
  );
  const ownership = world.requireComponent(entity, OwnershipComponentType);
  const rotation = world.requireComponent(entity, RotationComponentType);
  const behaviors = world.requireComponent(entity, BehaviorSetComponentType);
  const identity = world.requireComponent(entity, LifeIdentityComponentType);
  return Object.freeze({
    entityId: entity,
    x: position.x,
    y: position.y,
    essenceId: essence.essenceId,
    life: vitality.life,
    maximumLife: vitality.maximumLife,
    reproductionPoints: reproduction.points,
    playerId: ownership.playerId,
    teamId: ownership.teamId,
    rotationDegrees: rotation.degrees,
    behaviorIds: Object.freeze([...behaviors.behaviorIds]),
    behaviors: behaviors.behaviors,
    lifeId: identity.lifeId,
  });
}

export function collectLivingPositions(
  world: World,
): ReadonlyArray<readonly [EntityId, GridPositionComponent]> {
  return [
    ...world.query(LivingCellComponentType, GridPositionComponentType),
  ].map(([entity, , position]) => [entity, position] as const);
}

export function validateLivingCellData(input: LivingCellData): void {
  if (!Number.isSafeInteger(input.x) || !Number.isSafeInteger(input.y)) {
    throw new RangeError("cell coordinates must be safe integers");
  }
  for (const [label, value] of [
    ["life", input.life],
    ["maximumLife", input.maximumLife],
    ["reproductionPoints", input.reproductionPoints],
    ["rotationDegrees", input.rotationDegrees ?? 0],
  ] as const) {
    if (!Number.isFinite(value))
      throw new RangeError(`${label} must be finite`);
  }
  if (input.maximumLife < 0) {
    throw new RangeError("maximumLife must be non-negative");
  }
  for (const [label, value] of [
    ["essenceId", input.essenceId],
    ["playerId", input.playerId],
    ["teamId", input.teamId],
    ...(input.lifeId === undefined ? [] : [["lifeId", input.lifeId] as const]),
  ] as const) {
    if (!value.trim()) throw new RangeError(`${label} must not be empty`);
  }
  if (input.behaviors) createBehaviorSet(input.behaviors);
  else createBehaviorSetFromIds(input.behaviorIds ?? []);
}
