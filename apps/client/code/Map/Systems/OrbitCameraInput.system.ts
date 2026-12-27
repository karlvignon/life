import { SPAWN_FIXTURE } from "@/shared/content/fixtures";
import {
  CellGridResource,
  GridPositionComponentType,
  LivingCellTag,
  OwnershipComponentType,
} from "../../Core/Contracts/Cell.contract";
import { PlacementAimResource } from "../../Core/Contracts/Placement.contract";
import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
} from "../../Core/Contracts/Player.contract";
import type { MapDisplay } from "../../Core/Display/MapDisplay";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import {
  ControlsResource,
  InputStateResource,
  type InputState,
} from "../../Core/Runtime/ClientResources";
import { DeltaTimeResource } from "../../Core/Runtime/RuntimeResources";
import { EssenceRefComponentType } from "../../Plants/main";
import {
  GAME_COMMANDS,
  type KeyboardGameCommand,
} from "../../Core/Types/Controls.type";
import {
  MapCameraResource,
  type MapCamera,
} from "../Resources/MapCamera.resource";
import {
  MapOrbitResource,
  type MapOrbit,
} from "../Resources/MapOrbit.resource";
import { MapPickingResource } from "../Resources/MapPicking.resource";
import { MapViewportResource } from "../Resources/MapViewport.resource";
import { MAP_SYSTEMS } from "../SystemNames";
import {
  ORBIT_DRAG_SENSITIVITY,
  ORBIT_GLIDE_EPSILON,
  ORBIT_GLIDE_SECONDS,
  ORBIT_KEY_ZOOM_RATE,
  ORBIT_MAX_ZOOM,
  ORBIT_MIN_ZOOM,
  ORBIT_PAN_RATE,
  ORBIT_ROTATE_SPEED,
  ORBIT_WHEEL_ZOOM,
  orbitDistance,
  orbitScreenAxes,
} from "../Utilities/OrbitCamera";

/**
 * Caméra en orbite autour d'un point de la carte, à la façon d'un jeu de
 * stratégie : elle tourne autour de lui, s'en approche ou s'en éloigne dans
 * ses bornes, et vient regarder la case que le joueur désigne. Le mouvement
 * suit le temps réel de la frame, pas la vitesse de simulation.
 *
 * Désigner une case et poser une carte se font du même bouton : tant qu'une
 * carte est sélectionnée (`PlacementAim`), le clic est pour elle.
 *
 * Au lancement, elle se place face au point de départ du joueur : en volume
 * on ne voit qu'une part de la carte, autant que ce soit la sienne.
 */
export class OrbitCameraInputSystem implements System {
  readonly name = MAP_SYSTEMS.orbitCameraInput;
  readonly phase = SystemPhase.Input;
  readonly before = [MAP_SYSTEMS.gridLayout] as const;
  readonly reads = [
    InputStateResource,
    ControlsResource,
    DeltaTimeResource,
    CellGridResource,
    MapViewportResource,
    MapPickingResource,
    PlacementAimResource,
    // Le point de départ du joueur, pour s'y placer au lancement.
    SelectedPlayerResource,
    PlayerIdentityComponentType,
    LivingCellTag,
    GridPositionComponentType,
    OwnershipComponentType,
    EssenceRefComponentType,
  ] as const;
  readonly writes = [MapCameraResource, MapOrbitResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const input = world.resources.get(InputStateResource);
    const controls = world.resources.get(ControlsResource);
    const camera = world.resources.get(MapCameraResource);
    const orbit = world.resources.get(MapOrbitResource);
    const { display } = world.resources.get(MapViewportResource);
    const seconds = world.resources.get(DeltaTimeResource).milliseconds / 1000;
    const held = (command: KeyboardGameCommand): number =>
      controls.isHeld(command, input) ? 1 : 0;

    if (!orbit.framed) frameStart(world, camera, orbit, display);

    // Tourner : aux touches, ou en glissant le pointeur bouton tenu. Glisser
    // vers la droite tire la carte vers la droite : la caméra part à gauche.
    const turn =
      held(GAME_COMMANDS.rotateCameraRight) -
      held(GAME_COMMANDS.rotateCameraLeft);
    orbit.yaw += turn * ORBIT_ROTATE_SPEED * seconds;
    const dragButton = controls.getBinding(
      GAME_COMMANDS.dragRotateCamera,
    ).button;
    if (input.buttonsHeld.has(dragButton)) {
      orbit.yaw -= input.pointerMotion.x * ORBIT_DRAG_SENSITIVITY;
    }

    // Zoomer : aux touches, ou à la molette (vers soi, on s'éloigne).
    const zoom =
      held(GAME_COMMANDS.zoomCameraIn) - held(GAME_COMMANDS.zoomCameraOut);
    camera.zoom = clamp(
      camera.zoom *
        ORBIT_KEY_ZOOM_RATE ** (zoom * seconds) *
        ORBIT_WHEEL_ZOOM ** -input.wheel,
      ORBIT_MIN_ZOOM,
      ORBIT_MAX_ZOOM,
    );

    const focus = focusedCell(world, input);
    if (focus) {
      const center = display.cellCenter(focus.x, focus.y);
      orbit.glideTo = {
        x: center.x / display.pitch.x,
        y: center.y / display.pitch.y,
      };
    }

    // Déplacer le point visé, dans le sens où le joueur voit la carte.
    const panRight =
      held(GAME_COMMANDS.panCameraRight) - held(GAME_COMMANDS.panCameraLeft);
    const panUp =
      held(GAME_COMMANDS.panCameraUp) - held(GAME_COMMANDS.panCameraDown);
    if (panRight !== 0 || panUp !== 0) {
      // Le joueur reprend la main : la caméra ne glisse plus.
      orbit.glideTo = null;
      const { up, right } = orbitScreenAxes(orbit.yaw);
      // En diagonale, la caméra ne va pas plus vite que sur un seul axe.
      const step =
        (orbitDistance(camera.zoom, display) * ORBIT_PAN_RATE * seconds) /
        Math.hypot(panRight, panUp);
      camera.centerX +=
        ((panRight * right.x + panUp * up.x) * step) / display.pitch.x;
      camera.centerY +=
        ((panRight * right.z + panUp * up.z) * step) / display.pitch.y;
    } else if (orbit.glideTo) {
      const reached = 1 - Math.exp(-seconds / ORBIT_GLIDE_SECONDS);
      camera.centerX += (orbit.glideTo.x - camera.centerX) * reached;
      camera.centerY += (orbit.glideTo.y - camera.centerY) * reached;
      // Ce qu'il reste à parcourir, sur le sol : une colonne et une ligne
      // n'ont pas le même pas sur toute grille.
      const remaining = Math.hypot(
        (orbit.glideTo.x - camera.centerX) * display.pitch.x,
        (orbit.glideTo.y - camera.centerY) * display.pitch.y,
      );
      if (remaining < ORBIT_GLIDE_EPSILON * display.cellSize) {
        camera.centerX = orbit.glideTo.x;
        camera.centerY = orbit.glideTo.y;
        orbit.glideTo = null;
      }
    }

    // Le point visé reste sur la carte : elle ne peut pas quitter l'écran.
    const extent = display.mapSize(world.resources.get(CellGridResource));
    camera.centerX = clamp(camera.centerX, 0, extent.width / display.pitch.x);
    camera.centerY = clamp(camera.centerY, 0, extent.height / display.pitch.y);
  }
}

/**
 * Place la caméra face au point de départ du joueur sélectionné, dès que la
 * carte est arrivée ; à défaut (il a été détruit), face à l'une de ses
 * cellules. S'il n'en a aucune, elle reste où elle est, au centre.
 */
function frameStart(
  world: World,
  camera: MapCamera,
  orbit: MapOrbit,
  display: MapDisplay,
): void {
  const selected = world.resources.tryGet(SelectedPlayerResource);
  const playerId =
    selected &&
    world.getComponent(selected.entity, PlayerIdentityComponentType)?.playerId;
  let home: Readonly<{ x: number; y: number }> | null = null;
  for (const [entity, , position, ownership] of world.query(
    LivingCellTag,
    GridPositionComponentType,
    OwnershipComponentType,
  )) {
    // La carte est arrivée : on ne cherchera plus.
    orbit.framed = true;
    if (ownership.playerId !== playerId) continue;
    home ??= position;
    const essence = world.getComponent(entity, EssenceRefComponentType);
    if (essence?.essenceId === SPAWN_FIXTURE.essenceId) {
      home = position;
      break;
    }
  }
  if (!home) return;
  const center = display.cellCenter(home.x, home.y);
  camera.centerX = center.x / display.pitch.x;
  camera.centerY = center.y / display.pitch.y;
}

/** La case que le joueur vient de désigner à la caméra, s'il y en a une. */
function focusedCell(
  world: World,
  input: InputState,
): Readonly<{ x: number; y: number }> | null {
  if (input.pointerPresses.length === 0) return null;
  // Une carte est sélectionnée : le clic la pose.
  if (world.resources.tryGet(PlacementAimResource)?.armed) return null;
  const focusButton = world.resources
    .get(ControlsResource)
    .getBinding(GAME_COMMANDS.focusCamera).button;
  const picking = world.resources.get(MapPickingResource);
  let focus: Readonly<{ x: number; y: number }> | null = null;
  for (const press of input.pointerPresses) {
    if (press.button !== focusButton || press.overUi) continue;
    focus = picking.cellAt(press.x, press.y) ?? focus;
  }
  return focus;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}
