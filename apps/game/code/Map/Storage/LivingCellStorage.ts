import {
  CellChangeLogResource,
  CellGridResource,
  type CellRecord,
  CellRevisionResource,
  CellSpatialResource,
  GridPositionComponentType,
  LifeIdentityComponentType,
  LivingCellTag,
  OwnershipComponentType,
  ReproductionComponentType,
  RotationComponentType,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import type { CommandBuffer } from "../../Core/ECS/CommandBuffer";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { plantCellReplicaComponents } from "../../Plants/main";
import { packIndex } from "../Types/Grid.type";

/**
 * Recrée une cellule décidée par le serveur : même identité, même cycle de
 * naissance, mêmes valeurs. Aucune règle n'est revalidée (une vie au-dessus
 * de la vie maximale de base est légitime sous un modificateur) ; seule la
 * case doit exister et être libre.
 */
export function queueRestoreLivingCell(
  world: World,
  commands: CommandBuffer,
  record: CellRecord,
): EntityId {
  const grid = world.resources.get(CellGridResource);
  if (!grid.contains(record.x, record.y)) {
    throw new RangeError(`Cell (${record.x},${record.y}) is outside the grid`);
  }
  if (
    world.resources
      .get(CellSpatialResource)
      .hasCell(packIndex(record.x, record.y, grid.width))
  ) {
    throw new Error(`Cell (${record.x},${record.y}) is already occupied`);
  }
  return queueCellEntity(world, commands, record);
}

/** Réserve la case et met en file l'entité avec tous ses composants. */
function queueCellEntity(
  world: World,
  commands: CommandBuffer,
  input: CellRecord,
): EntityId {
  const grid = world.resources.get(CellGridResource);
  const index = packIndex(input.x, input.y, grid.width);
  const spatial = world.resources.get(CellSpatialResource);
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
      Object.freeze({ degrees: input.rotationDegrees }),
    )
    .addComponent(
      entity,
      LifeIdentityComponentType,
      Object.freeze({ lifeId: input.lifeId }),
    );
  // Essence, comportements, âge : Plants décrit ce qu'elle apporte.
  for (const { type, value } of plantCellReplicaComponents(input)) {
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
  // Ses modificateurs partent par la même trame (`applyModifierChanges`).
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
