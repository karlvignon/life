import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import type { System } from "../../Core/ECS/System";
import { MAP_SYSTEMS } from "../SystemNames";
import { SystemPhase } from "../../Core/ECS/System";
import { InputStateResource } from "../../Core/Runtime/RuntimeResources";
import { HoveredGridCellResource } from "../Resources/HoveredGridCell.resource";
import { MapViewportResource } from "../Resources/MapViewport.resource";
import { screenToGrid } from "../Utilities/Viewport";

/**
 * Traduit la position du pointeur en case de grille survolée. Aucune case
 * n'est survolée quand le pointeur passe au-dessus d'un panneau.
 */
export class HoverInputSystem implements System {
  readonly name = MAP_SYSTEMS.hoverInput;
  readonly phase = SystemPhase.Input;
  readonly after = [MAP_SYSTEMS.gridLayout] as const;
  readonly reads = [
    InputStateResource,
    MapViewportResource,
    CellGridResource,
  ] as const;
  readonly writes = [HoveredGridCellResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const { pointer } = world.resources.get(InputStateResource);
    const hovered = world.resources.get(HoveredGridCellResource);
    const next =
      pointer && !pointer.overUi
        ? screenToGrid(
            world.resources.get(MapViewportResource),
            world.resources.get(CellGridResource),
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
