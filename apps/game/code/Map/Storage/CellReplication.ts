import { restoreCellAttributeBases } from "../../Attributes/main";
import {
  type CellChanges,
  CellChangeLogResource,
  CellGridResource,
  type CellRecord,
  CellRevisionResource,
  CellSpatialResource,
  LifeIdentityComponentType,
  LivingCellTag,
  OwnershipComponentType,
  RotationComponentType,
} from "../../Core/Contracts/Cell.contract";
import type { CommandBuffer } from "../../Core/ECS/CommandBuffer";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { plantCellBehaviors } from "../../Plants/main";
import {
  queueDespawnLivingCell,
  queueRestoreLivingCell,
} from "./LivingCellStorage";

/**
 * Réplication des cellules : ce que le client refait de la carte reçue du
 * serveur. Une cellule voyage dans son état complet (`CellRecord`) ; une
 * case vidée, par son index.
 */

/** Remplace toutes les cellules d'une réplique par celles de l'autorité. */
export function restoreCells(
  world: World,
  commands: CommandBuffer,
  cells: ReadonlyArray<CellRecord>,
): void {
  for (const [entity] of world.query(LivingCellTag)) {
    queueDespawnLivingCell(world, commands, entity);
  }
  for (const record of cells) queueRestoreLivingCell(world, commands, record);
}

/**
 * Applique à une réplique les changements décidés par l'autorité. Les cases
 * vidées passent d'abord : une cellule peut naître dans la même trame sur la
 * case d'une morte.
 *
 * Tout passe par `commands` : à flusher avant d'appliquer la trame suivante,
 * qui peut modifier une cellule née dans celle-ci.
 */
export function applyCellChanges(
  world: World,
  commands: CommandBuffer,
  { upserts, removed }: CellChanges,
): void {
  const grid = world.resources.get(CellGridResource);
  const spatial = world.resources.get(CellSpatialResource);
  for (const index of removed) {
    const occupant = spatial.getByIndex(index);
    if (occupant !== undefined) {
      queueDespawnLivingCell(world, commands, occupant);
    }
  }
  for (const record of upserts) {
    const occupant = spatial.getAt(record.x, record.y, grid.width);
    if (occupant === undefined) {
      queueRestoreLivingCell(world, commands, record);
    } else if (
      world.getComponent(occupant, LifeIdentityComponentType)?.lifeId ===
      record.lifeId
    ) {
      queueCellUpdate(world, commands, occupant, record);
    } else {
      // Une autre cellule occupe la case : elle est morte chez l'autorité.
      queueDespawnLivingCell(world, commands, occupant);
      queueRestoreLivingCell(world, commands, record);
    }
  }
}

/** Aligne une cellule déjà connue sur son nouvel état. */
function queueCellUpdate(
  world: World,
  commands: CommandBuffer,
  entity: EntityId,
  record: CellRecord,
): void {
  const behaviors = plantCellBehaviors(record);
  commands
    .addComponent(
      entity,
      OwnershipComponentType,
      Object.freeze({ playerId: record.playerId, teamId: record.teamId }),
    )
    .addComponent(
      entity,
      RotationComponentType,
      Object.freeze({ degrees: record.rotationDegrees }),
    )
    .addComponent(entity, behaviors.type, behaviors.value)
    .defer(() => {
      // Les bases appartiennent à Attributes : lui seul les écrit.
      restoreCellAttributeBases(world, entity, record);
      world.resources.get(CellChangeLogResource).push({
        x: record.x,
        y: record.y,
        alive: true,
        essenceId: record.essenceId,
      });
      world.resources.get(CellRevisionResource).increment();
    });
}
