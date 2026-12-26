import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import type { System } from "../../Core/ECS/System";
import { MAP_SYSTEMS } from "../SystemNames";
import { SystemPhase } from "../../Core/ECS/System";
import {
  ControlsResource,
  InputStateResource,
} from "../../Core/Runtime/ClientResources";
import { DeltaTimeResource } from "../../Core/Runtime/RuntimeResources";
import {
  GAME_COMMANDS,
  type KeyboardGameCommand,
} from "../../Core/Types/Controls.type";
import { MapCameraResource } from "../Resources/MapCamera.resource";
import { MapViewportResource } from "../Resources/MapViewport.resource";
import {
  CAMERA_MAX_ZOOM,
  CAMERA_MIN_ZOOM,
  CAMERA_PAN_SPEED,
  CAMERA_ZOOM_RATE,
} from "../Types/Map.type";

/**
 * Déplace et zoome la caméra tant que ses commandes sont maintenues. Le
 * mouvement suit le temps réel de la frame, pas la vitesse de simulation.
 */
export class CameraInputSystem implements System {
  readonly name = "map.camera-input";
  readonly phase = SystemPhase.Input;
  readonly before = [MAP_SYSTEMS.gridLayout] as const;
  readonly reads = [
    InputStateResource,
    ControlsResource,
    DeltaTimeResource,
    CellGridResource,
    MapViewportResource,
  ] as const;
  readonly writes = [MapCameraResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const input = world.resources.get(InputStateResource);
    const controls = world.resources.get(ControlsResource);
    const held = (command: KeyboardGameCommand): number =>
      controls.isHeld(command, input) ? 1 : 0;
    const panX =
      held(GAME_COMMANDS.panCameraRight) - held(GAME_COMMANDS.panCameraLeft);
    const panY =
      held(GAME_COMMANDS.panCameraDown) - held(GAME_COMMANDS.panCameraUp);
    const zoom =
      held(GAME_COMMANDS.zoomCameraIn) - held(GAME_COMMANDS.zoomCameraOut);
    if (panX === 0 && panY === 0 && zoom === 0) return;

    const seconds = world.resources.get(DeltaTimeResource).milliseconds / 1000;
    const camera = world.resources.get(MapCameraResource);
    const grid = world.resources.get(CellGridResource);
    const { cellSize } = world.resources.get(MapViewportResource);

    camera.zoom = clamp(
      camera.zoom * CAMERA_ZOOM_RATE ** (zoom * seconds),
      CAMERA_MIN_ZOOM,
      CAMERA_MAX_ZOOM,
    );
    // Vitesse constante à l'écran : en cases, elle dépend du zoom.
    const cells = (CAMERA_PAN_SPEED * seconds) / (cellSize * camera.zoom);
    // Le point visé reste sur la carte : elle ne peut pas quitter l'écran.
    camera.centerX = clamp(camera.centerX + panX * cells, 0, grid.width);
    camera.centerY = clamp(camera.centerY + panY * cells, 0, grid.height);
  }
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}
