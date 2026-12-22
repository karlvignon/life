import {
  CellChangeLogResource,
  CellGridResource,
  CellRevisionResource,
  CellSpatialResource,
  GridPositionComponentType,
  LifeIdentityComponentType,
  type LivingCellData,
  LivingCellTag,
  OwnershipComponentType,
  ReproductionComponentType,
  RotationComponentType,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import { clampAttribute } from "@/shared/contracts/Attribute";
import type { CommandBuffer } from "../../Core/ECS/CommandBuffer";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { plantCellComponents } from "../../Plants/main";
import { packIndex } from "../Types/Grid.type";
import { LifeIdSequenceResource } from "../Resources/LifeIdSequence.resource";

export function queueSpawnLivingCell(
  world: World,
  commands: CommandBuffer,
  input: LivingCellData,
): EntityId {
  validateLivingCellData(input);
  // Essence, comportements, âge : Plants décrit ce qu'elle apporte, et
  // refuse ici des comportements invalides, avant toute commande.
  const plantComponents = plantCellComponents(
    input,
    world.resources.tryGet(SimulationStepResource)?.cycle ?? 0,
  );
  const grid = world.resources.get(CellGridResource);
  if (!grid.contains(input.x, input.y)) {
    throw new RangeError(`Cell (${input.x},${input.y}) is outside the grid`);
  }

  const index = packIndex(input.x, input.y, grid.width);
  const spatial = world.resources.get(CellSpatialResource);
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
    .addTag(entity, LivingCellTag)
    .addComponent(
      entity,
      GridPositionComponentType,
      Object.freeze({ x: input.x, y: input.y }),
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
    .addComponent(entity, LifeIdentityComponentType, Object.freeze({ lifeId }));
  for (const { type, value } of plantComponents) {
    commands.addComponent(entity, type, value);
  }
  commands.defer(() => {
    world.resources.get(CellChangeLogResource).push({
      x: input.x,
      y: input.y,
      alive: true,
      essenceId: input.essenceId,
    });
    world.resources.get(CellRevisionResource).increment();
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
  if (!position || !world.hasComponent(entity, LivingCellTag)) return false;
  const spatial = world.resources.get(CellSpatialResource);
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
  // Ses modificateurs partent avec elle : Attributes observe sa disparition.
  commands.destroyEntity(entity).defer(() => {
    world.resources.get(CellChangeLogResource).push({
      x: position.x,
      y: position.y,
      alive: false,
      essenceId: null,
    });
    world.resources.get(CellRevisionResource).increment();
  });
  return true;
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
  // Les invariants du moteur d'attributs valent dès la création.
  for (const attribute of [
    "life",
    "maximumLife",
    "reproductionPoints",
  ] as const) {
    if (clampAttribute(attribute, input[attribute]) !== input[attribute]) {
      throw new RangeError(`${attribute} is out of bounds`);
    }
  }
  if (input.life > input.maximumLife) {
    throw new RangeError("life must not exceed maximumLife");
  }
  for (const [label, value] of [
    ["essenceId", input.essenceId],
    ["playerId", input.playerId],
    ["teamId", input.teamId],
    ...(input.lifeId === undefined ? [] : [["lifeId", input.lifeId] as const]),
  ] as const) {
    if (!value.trim()) throw new RangeError(`${label} must not be empty`);
  }
}
