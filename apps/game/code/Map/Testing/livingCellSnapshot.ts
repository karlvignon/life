import {
  GridPositionComponentType,
  LifeIdentityComponentType,
  type LivingCellData,
  OwnershipComponentType,
  ReproductionComponentType,
  RotationComponentType,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import type { BehaviorInstance } from "@/shared/contracts/Behavior";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import {
  BehaviorSetComponentType,
  EssenceRefComponentType,
} from "../../Plants/main";

/** Vue à plat d'une cellule vivante, pour les assertions de test. */
export interface LivingCellSnapshot extends Required<
  Omit<
    LivingCellData,
    "behaviors" | "behaviorIds" | "rotationDegrees" | "lifeId"
  >
> {
  readonly entityId: EntityId;
  readonly rotationDegrees: number;
  readonly behaviorIds: ReadonlyArray<string>;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  readonly lifeId: string;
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
    behaviorIds: Object.freeze(
      behaviors.behaviors.map(({ behaviorId }) => behaviorId),
    ),
    behaviors: behaviors.behaviors,
    lifeId: identity.lifeId,
  });
}
