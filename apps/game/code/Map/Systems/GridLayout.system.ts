import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { ScreenSizeResource } from "../../Core/Runtime/RuntimeResources";
import { GridResource } from "../Resources/Grid.resource";
import { MapCommandQueueResource } from "../Resources/MapCommandQueue.resource";
import { MapViewportResource } from "../Resources/MapViewport.resource";
import { computeGridSize } from "../Types/Map.type";

/**
 * Adapte la grille à la surface d'affichage : demande un redimensionnement
 * quand le nombre de cases change et recentre la grille à l'écran.
 */
export class GridLayoutSystem implements System {
  readonly name = "map.grid-layout";
  readonly phase = SystemPhase.Input;
  readonly reads = [ScreenSizeResource, GridResource] as const;
  readonly writes = [MapViewportResource, MapCommandQueueResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const screen = world.resources.get(ScreenSizeResource);
    const viewport = world.resources.get(MapViewportResource);
    const grid = world.resources.get(GridResource);
    const { gridWidth, gridHeight } = computeGridSize(
      screen.width,
      screen.height,
      viewport.cellSize,
    );

    if (gridWidth !== grid.width || gridHeight !== grid.height) {
      world.resources
        .get(MapCommandQueueResource)
        .enqueue({ kind: "resize-grid", width: gridWidth, height: gridHeight });
    }
    viewport.originX = (screen.width - gridWidth * viewport.cellSize) / 2;
    viewport.originY = (screen.height - gridHeight * viewport.cellSize) / 2;
  }
}
