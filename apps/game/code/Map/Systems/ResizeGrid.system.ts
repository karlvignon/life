import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { GridResource, GridState } from "../Resources/Grid.resource";
import { MapChangeBufferResource } from "../Resources/MapChangeBuffer.resource";
import { MapCommandQueueResource } from "../Resources/MapCommandQueue.resource";
import { MapRevisionResource } from "../Resources/MapRevision.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";
import { collectLivingPositions } from "../Storage/LivingCellStorage";

export class ResizeGridSystem implements System {
  readonly name = "map.resize-grid";
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = 50;

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const queue = world.resources.get(MapCommandQueueResource);
    for (const request of queue.take("resize-grid")) {
      if (request.command.kind !== "resize-grid") continue;
      const { width, height } = request.command;
      try {
        // Valide avant toute mutation.
        new GridState(width, height);
        const grid = world.resources.get(GridResource);
        if (grid.width === width && grid.height === height) {
          queue.resolve(request.id, { accepted: true });
          continue;
        }
        const spatial = world.resources.get(SpatialIndexResource);
        const previousWidth = grid.width;
        const previousHeight = grid.height;
        const all = collectLivingPositions(world);
        const retained = all.filter(
          ([, position]) =>
            position.x >= 0 &&
            position.x < width &&
            position.y >= 0 &&
            position.y < height,
        );
        const retainedEntities = new Set(retained.map(([entity]) => entity));
        const pruned = all.filter(([entity]) => !retainedEntities.has(entity));

        commands.stageResourceMutation(
          () => {
            grid.resize(width, height);
            spatial.rebuild(retained, width);
          },
          () => {
            grid.resize(previousWidth, previousHeight);
            spatial.rebuild(all, previousWidth);
          },
        );
        for (const [entity, position] of pruned) {
          commands.destroyEntity(entity).defer(() => {
            world.resources.get(MapChangeBufferResource).push({
              x: position.x,
              y: position.y,
              alive: false,
              essenceId: null,
            });
          });
        }
        commands.defer(() =>
          world.resources.get(MapRevisionResource).increment(),
        );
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
