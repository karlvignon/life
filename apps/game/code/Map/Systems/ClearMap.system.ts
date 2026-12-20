import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { LivingCellComponentType } from "../Components/LivingCell.component";
import { MapCommandQueueResource } from "../Resources/MapCommandQueue.resource";
import { queueDespawnLivingCell } from "../Storage/LivingCellStorage";

export class ClearMapSystem implements System {
  readonly name = "map.clear";
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = 40;

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const queue = world.resources.get(MapCommandQueueResource);
    for (const request of queue.take("clear-map")) {
      for (const [entity] of world.query(LivingCellComponentType)) {
        queueDespawnLivingCell(world, commands, entity);
      }
      queue.resolve(request.id, { accepted: true });
    }
  }
}
