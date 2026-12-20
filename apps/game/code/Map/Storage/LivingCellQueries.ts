import type { EssenceId } from "../../../../shared/contracts/Essence";
import type { TeamId } from "../../../../shared/contracts/Team";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { GridPositionComponentType } from "../Components/GridPosition.component";
import { LivingCellComponentType } from "../Components/LivingCell.component";
import { OwnershipComponentType } from "../Components/Ownership.component";

export function livingCellEntities(world: World): ReadonlyArray<EntityId> {
  return [...world.query(LivingCellComponentType)].map(([entity]) => entity);
}

export function livingCellEntitiesByEssence(
  world: World,
  essenceId: EssenceId,
): ReadonlyArray<EntityId> {
  return [
    ...world.query(LivingCellComponentType, EssenceRefComponentType),
  ].flatMap(([entity, , essence]) =>
    essence.essenceId === essenceId ? [entity] : [],
  );
}

export function livingCellEntitiesByTeam(
  world: World,
  teamId: TeamId,
): ReadonlyArray<EntityId> {
  return [
    ...world.query(LivingCellComponentType, OwnershipComponentType),
  ].flatMap(([entity, , ownership]) =>
    ownership.teamId === teamId ? [entity] : [],
  );
}

export function livingCellEntitiesInArea(
  world: World,
  area: Readonly<{ x: number; y: number; width: number; height: number }>,
): ReadonlyArray<EntityId> {
  if (area.width < 0 || area.height < 0) {
    throw new RangeError("area dimensions must be non-negative");
  }
  return [
    ...world.query(LivingCellComponentType, GridPositionComponentType),
  ].flatMap(([entity, , position]) =>
    position.x >= area.x &&
    position.x < area.x + area.width &&
    position.y >= area.y &&
    position.y < area.y + area.height
      ? [entity]
      : [],
  );
}
