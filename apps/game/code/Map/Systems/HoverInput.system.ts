import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { InputStateResource } from "../../Core/Runtime/RuntimeResources";
import { GridResource } from "../Resources/Grid.resource";
import { HoveredGridCellResource } from "../Resources/HoveredGridCell.resource";
import { MapViewportResource } from "../Resources/MapViewport.resource";
import { screenToGrid } from "../Utilities/Viewport";

/**
 * Traduit la position du pointeur en case de grille survolée. Aucune case
 * n'est survolée quand le pointeur passe au-dessus d'un panneau.
 */
export class HoverInputSystem implements System {
  readonly name = "map.hover-input";
  readonly phase = SystemPhase.Input;
  readonly after = ["map.grid-layout"] as const;
  readonly reads = [
    InputStateResource,
    MapViewportResource,
    GridResource,
  ] as const;
  readonly writes = [HoveredGridCellResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const { pointer } = world.resources.get(InputStateResource);
    const hovered = world.resources.get(HoveredGridCellResource);
    const next =
      pointer && !pointer.overUi
        ? screenToGrid(
            world.resources.get(MapViewportResource),
            world.resources.get(GridResource),
            pointer.x,
            pointer.y,
          )
        : null;
    if (next?.x === hovered.position?.x && next?.y === hovered.position?.y) {
      return;
    }
    hovered.position = next && Object.freeze(next);
  }
}
