import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  BehaviorSetComponentType,
  createBehaviorSetFromIds,
} from "../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { OwnershipComponentType } from "../Components/Ownership.component";
import { RotationComponentType } from "../Components/Rotation.component";
import { GridResource } from "../Resources/Grid.resource";
import { MapChangeBufferResource } from "../Resources/MapChangeBuffer.resource";
import { MapCommandQueueResource } from "../Resources/MapCommandQueue.resource";
import { MapRevisionResource } from "../Resources/MapRevision.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";
import {
  queueSpawnLivingCell,
  validateLivingCellData,
} from "../Storage/LivingCellStorage";
import { PlacementValidationSystem } from "./PlacementValidation.system";

export class PlacementSystem implements System {
  readonly name = "map.placement";
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = 30;

  constructor(private readonly validation = new PlacementValidationSystem()) {}

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const queue = world.resources.get(MapCommandQueueResource);
    const grid = world.resources.get(GridResource);
    const spatial = world.resources.get(SpatialIndexResource);
    for (const request of queue.take("place-cells")) {
      if (request.command.kind !== "place-cells") continue;
      const { cells, template } = request.command;
      const result = this.validation.validate(world, cells, template.essenceId);
      if (!result.accepted) {
        queue.resolve(request.id, { accepted: false, reason: result.reason });
        continue;
      }
      try {
        for (const position of cells) {
          const data = { ...template, ...position };
          validateLivingCellData(data);
          const occupant = spatial.getAt(position.x, position.y, grid.width);
          if (occupant === undefined) {
            queueSpawnLivingCell(world, commands, data);
            continue;
          }
          const essence = world.requireComponent(
            occupant,
            EssenceRefComponentType,
          );
          commands
            .addComponent(
              occupant,
              OwnershipComponentType,
              Object.freeze({
                playerId: template.playerId,
                teamId: template.teamId,
              }),
            )
            .addComponent(
              occupant,
              RotationComponentType,
              Object.freeze({ degrees: template.rotationDegrees ?? 0 }),
            )
            .addComponent(
              occupant,
              BehaviorSetComponentType,
              createBehaviorSetFromIds(template.behaviorIds ?? []),
            )
            .defer(() => {
              world.resources.get(MapChangeBufferResource).push({
                ...position,
                alive: true,
                essenceId: essence.essenceId,
              });
              world.resources.get(MapRevisionResource).increment();
            });
        }
        queue.resolve(request.id, { accepted: true });
      } catch (error) {
        queue.resolve(request.id, {
          accepted: false,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
}
