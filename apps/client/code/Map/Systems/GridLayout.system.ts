import type { System } from "../../Core/ECS/System";
import { MAP_SYSTEMS } from "../SystemNames";
import { SystemPhase } from "../../Core/ECS/System";
import { ScreenSizeResource } from "../../Core/Runtime/ClientResources";
import { MapCameraResource } from "../Resources/MapCamera.resource";
import { MapViewportResource } from "../Resources/MapViewport.resource";

/**
 * Place la carte à l'écran : le point visé par la caméra tombe au centre de
 * la surface d'affichage. Ni la fenêtre ni la caméra ne changent la carte ;
 * ce qui dépasse de l'écran n'est simplement pas visible.
 */
export class GridLayoutSystem implements System {
  readonly name = MAP_SYSTEMS.gridLayout;
  readonly phase = SystemPhase.Input;
  readonly reads = [ScreenSizeResource, MapCameraResource] as const;
  readonly writes = [MapViewportResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const screen = world.resources.get(ScreenSizeResource);
    const camera = world.resources.get(MapCameraResource);
    const viewport = world.resources.get(MapViewportResource);
    // Le point visé se compte en colonnes et en lignes : leur pas à l'écran
    // dépend de la forme des cases.
    const { pitch } = viewport.display;
    const columnSize = pitch.x * camera.zoom;
    const rowSize = pitch.y * camera.zoom;
    viewport.scale = camera.zoom;
    // Pixels entiers : un décalage fractionnaire floute le quadrillage.
    viewport.originX = Math.round(
      screen.width / 2 - camera.centerX * columnSize,
    );
    viewport.originY = Math.round(screen.height / 2 - camera.centerY * rowSize);
  }
}
