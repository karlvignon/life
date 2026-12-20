import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { GridResource } from "../Resources/Grid.resource";
import { MapCommandQueueResource } from "../Resources/MapCommandQueue.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";
import { queueDespawnLivingCell } from "../Storage/LivingCellStorage";

export class DespawnCellSystem implements System {
  readonly name = "map.despawn-cell";
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = 20;

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const queue = world.resources.get(MapCommandQueueResource);
    const grid = world.resources.get(GridResource);
    const spatial = world.resources.get(SpatialIndexResource);
    for (const request of queue.take("despawn-cell")) {
      if (request.command.kind !== "despawn-cell") continue;
      const { x, y } = request.command;
      const entity = grid.contains(x, y)
        ? spatial.getAt(x, y, grid.width)
        : undefined;
      if (entity === undefined) {
        queue.resolve(request.id, {
          accepted: false,
          reason: "cell is empty or out of bounds",
        });
        continue;
      }
      queueDespawnLivingCell(world, commands, entity);
      queue.resolve(request.id, { accepted: true });
    }
  }
}
