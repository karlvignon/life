import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { MapCommandQueueResource } from "../Resources/MapCommandQueue.resource";
import { queueSpawnLivingCell } from "../Storage/LivingCellStorage";

export class SpawnCellSystem implements System {
  readonly name = "map.spawn-cell";
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = 10;
  readonly reads = [MapCommandQueueResource] as const;

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const queue = world.resources.get(MapCommandQueueResource);
    for (const request of queue.take("spawn-cell")) {
      if (request.command.kind !== "spawn-cell") continue;
      try {
        queueSpawnLivingCell(world, commands, request.command.cell);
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
