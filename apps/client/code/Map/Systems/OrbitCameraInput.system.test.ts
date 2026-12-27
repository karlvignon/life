import { SPAWN_FIXTURE } from "@/shared/content/fixtures";
import type { GridKind } from "@/shared/content/map/grid";
import { describe, expect, it } from "vitest";
import {
  InnateModifierSourceResource,
  installAttributeState,
} from "../../Attributes/main";
import { CellCommandGatewayResource } from "../../Core/Contracts/Cell.contract";
import {
  PlacementAimResource,
  type PlacementAim,
} from "../../Core/Contracts/Placement.contract";
import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import { installCoreState, registerCoreClient } from "../../Core/main";
import {
  ControlsResource,
  UiLayersResource,
} from "../../Core/Runtime/ClientResources";
import { FakePlatform } from "../../Core/Runtime/FakePlatform";
import { GameRuntime } from "../../Core/Runtime/GameRuntime";
import type { HitTarget } from "../../Core/Runtime/Platform";
import {
  DEFAULT_GAME_CONTROLS,
  GAME_COMMANDS,
} from "../../Core/Types/Controls.type";
import {
  BehaviorCatalogResource,
  createBehaviorCatalog,
  createEssenceCatalog,
  EssenceCatalogResource,
  PLANTS_INNATE_MODIFIER_SOURCE,
} from "../../Plants/main";
import { MapCameraResource } from "../Resources/MapCamera.resource";
import {
  MapOrbitResource,
  type MapOrbit,
} from "../Resources/MapOrbit.resource";
import { MapPickingResource } from "../Resources/MapPicking.resource";
import { MapViewportResource } from "../Resources/MapViewport.resource";
import { installMapResources } from "../Resources/installMapResources";
import { cellRecord, type CellSeed } from "../Testing/cellRecord";
import {
  ORBIT_DRAG_SENSITIVITY,
  ORBIT_GLIDE_SECONDS,
  ORBIT_KEY_ZOOM_RATE,
  ORBIT_MAX_ZOOM,
  ORBIT_MIN_ZOOM,
  ORBIT_PAN_RATE,
  ORBIT_ROTATE_SPEED,
  ORBIT_WHEEL_ZOOM,
  orbitDistance,
  orbitPose,
  orbitScreenAxes,
  type GroundPoint,
} from "../Utilities/OrbitCamera";
import { GridLayoutSystem } from "./GridLayout.system";
import { OrbitCameraInputSystem } from "./OrbitCameraInput.system";

const WIDTH = 20;
const HEIGHT = 12;
const CELL_SIZE = 16;
const SCREEN = { width: 400, height: 300 };
const FRAME_SECONDS = 0.016;
const QUARTER_TURN = Math.PI / 2;
const PLAYER_ID = "player:1";
const OTHER_PLAYER_ID = "player:2";

/** Sur une ligne impaire : décalée d'une demi-case en cases hexagonales. */
const CELL: CellSeed = {
  x: 3,
  y: 9,
  essenceId: "flora",
  life: 80,
  maximumLife: 100,
  reproductionPoints: 7,
  playerId: PLAYER_ID,
  teamId: "team:blue",
};
/** Une case loin du centre de la carte, où la caméra démarre. */
const FAR_CELL = { x: 16, y: 1 };

/** Touche physique liée à une commande clavier, lue dans la config. */
function keyOf(command: keyof typeof DEFAULT_GAME_CONTROLS): string {
  const binding = DEFAULT_GAME_CONTROLS[command];
  if (binding.kind !== "keyboard") throw new Error(`${command} has no key`);
  return binding.code;
}

/**
 * Une carte regardée en orbite, menée par les entrées d'une plateforme
 * factice : Core échantillonne touches, boutons, molette et pointeur, le
 * système d'orbite en fait des mouvements de caméra.
 */
function setup(kind: GridKind) {
  const platform = new FakePlatform(SCREEN.width, SCREEN.height);
  const runtime = new GameRuntime();
  const { world } = runtime;
  installCoreState(runtime);
  registerCoreClient(runtime, platform);
  installAttributeState(world);
  installMapResources(world, WIDTH, HEIGHT, CELL_SIZE, kind);
  const behaviors = createBehaviorCatalog();
  world.resources.add(BehaviorCatalogResource, behaviors);
  world.resources.add(EssenceCatalogResource, createEssenceCatalog(behaviors));
  world.resources.add(
    InnateModifierSourceResource,
    PLANTS_INNATE_MODIFIER_SOURCE,
  );
  const orbit: MapOrbit = { yaw: 0, glideTo: null, framed: false };
  runtime
    .addResource(MapOrbitResource, orbit)
    .addSystem(new OrbitCameraInputSystem())
    .addSystem(new GridLayoutSystem());
  const panel: HitTarget = {};
  world.resources.get(UiLayersResource).add(panel);
  const camera = world.resources.get(MapCameraResource);
  const { display } = world.resources.get(MapViewportResource);
  const controls = world.resources.get(ControlsResource);
  const extent = display.mapSize({ width: WIDTH, height: HEIGHT });

  const game = {
    world,
    platform,
    camera,
    orbit,
    display,
    extent,
    focusButton: controls.getBinding(GAME_COMMANDS.focusCamera).button,
    dragButton: controls.getBinding(GAME_COMMANDS.dragRotateCamera).button,
    waypointButton: controls.getBinding(GAME_COMMANDS.placeWaypoint).button,
    frame: (seconds = FRAME_SECONDS) => runtime.tick(seconds * 1000),
    /** Une frame où ces touches, et elles seules, sont tenues. */
    hold(seconds: number, ...codes: string[]): void {
      platform.releaseKeys();
      platform.holdKeys(...codes);
      runtime.tick(seconds * 1000);
      platform.releaseKeys();
    },
    /** Où est la caméra et ce qu'elle regarde, comme la scène la placera. */
    pose: () => orbitPose(camera, orbit, display),
    /** Point du sol que la caméra regarde, dans l'unité de `MapDisplay`. */
    aimed: (): GroundPoint => game.pose().target,
    /** Point du sol où est le centre de cette case. */
    groundOf(x: number, y: number): GroundPoint {
      const center = display.cellCenter(x, y);
      return { x: center.x, z: center.y };
    },
    /** Fait tourner les frames jusqu'à ce que la caméra ne glisse plus. */
    arrive(): void {
      let frames = 0;
      do {
        runtime.tick(FRAME_SECONDS * 1000);
        frames++;
      } while (orbit.glideTo !== null && frames < 1000);
    },
    /** Regarde ce point du sol, sans attendre. */
    lookAt(point: GroundPoint): void {
      camera.centerX = point.x / display.pitch.x;
      camera.centerY = point.z / display.pitch.y;
    },
    /** Remplace la visée : tout point de l'écran désigne cette case. */
    aimEverywhereAt(cell: Readonly<{ x: number; y: number }> | null): void {
      world.resources.set(MapPickingResource, { cellAt: () => cell });
    },
    /** Clic de focus quelque part sur la surface de jeu. */
    focusClick(x = SCREEN.width / 2, y = SCREEN.height / 2): void {
      platform.press(x, y, game.focusButton);
    },
    /** Met un panneau d'interface sous le pointeur, ou l'en retire. */
    hoverPanel(hovered: boolean): void {
      platform.pointerTarget = hovered ? panel : null;
    },
    /** Point de l'écran où la carte à plat montre le centre de cette case. */
    flatScreenOf(x: number, y: number) {
      const viewport = world.resources.get(MapViewportResource);
      const center = display.cellCenter(x, y);
      return {
        x: viewport.originX + center.x * viewport.scale,
        y: viewport.originY + center.y * viewport.scale,
      };
    },
    spawn(cell: CellSeed): void {
      const commands = world.commands();
      world.resources
        .get(CellCommandGatewayResource)
        .restore(world, commands, cellRecord(cell));
      commands.flush();
    },
    selectPlayer(playerId: string): void {
      const entity = world.createEntity();
      world.addComponent(entity, PlayerIdentityComponentType, {
        playerId,
        label: playerId,
      });
      world.addComponent(entity, TeamMembershipComponentType, {
        teamId: CELL.teamId,
      });
      world.resources.add(SelectedPlayerResource, { entity });
    },
  };
  return game;
}

function distanceBetween(from: GroundPoint, to: GroundPoint): number {
  return Math.hypot(to.x - from.x, to.z - from.z);
}

function expectGroundPoint(actual: GroundPoint, expected: GroundPoint): void {
  expect(actual.x).toBeCloseTo(expected.x, 6);
  expect(actual.z).toBeCloseTo(expected.z, 6);
}

describe.each(["square", "hex"] as const)(
  "map.orbit-camera-input, on a map of %s cells",
  (kind) => {
    it("leaves the camera alone while nothing is asked", () => {
      const game = setup(kind);
      const camera = { ...game.camera };

      game.frame();

      expect(game.camera).toEqual(camera);
      expect(game.orbit).toMatchObject({ yaw: 0, glideTo: null });
    });

    describe("turning", () => {
      it("turns around the aimed point at a fixed speed while a rotation key is held", () => {
        const game = setup(kind);
        const aimed = game.aimed();

        game.hold(0.25, keyOf(GAME_COMMANDS.rotateCameraRight));
        expect(game.orbit.yaw).toBeCloseTo(ORBIT_ROTATE_SPEED * 0.25);
        // La caméra est partie vers la droite de ce qu'elle regarde.
        expect(game.pose().position.x).toBeGreaterThan(aimed.x);

        game.hold(0.5, keyOf(GAME_COMMANDS.rotateCameraLeft));
        expect(game.orbit.yaw).toBeCloseTo(-ORBIT_ROTATE_SPEED * 0.25);
        expect(game.pose().position.x).toBeLessThan(aimed.x);
        expectGroundPoint(game.aimed(), aimed);
      });

      it("does not turn while both rotation keys are held", () => {
        const game = setup(kind);

        game.hold(
          0.25,
          keyOf(GAME_COMMANDS.rotateCameraLeft),
          keyOf(GAME_COMMANDS.rotateCameraRight),
        );

        expect(game.orbit.yaw).toBe(0);
      });

      it("turns with the pointer dragged sideways, the drag button held", () => {
        const game = setup(kind);
        const aimed = game.aimed();
        game.platform.pointer = { x: 100, y: 100 };
        game.frame();

        game.platform.holdButtons(game.dragButton);
        game.platform.pointer = { x: 140, y: 130 };
        game.frame();

        // Seul le déplacement horizontal compte.
        expect(game.orbit.yaw).toBeCloseTo(-40 * ORBIT_DRAG_SENSITIVITY);
        // Tirer la carte vers la droite envoie la caméra à gauche.
        expect(game.pose().position.x).toBeLessThan(aimed.x);
        expectGroundPoint(game.aimed(), aimed);
      });

      it("does not turn with the pointer when the drag button is not held", () => {
        const game = setup(kind);
        game.platform.pointer = { x: 100, y: 100 };
        game.frame();

        game.platform.pointer = { x: 140, y: 100 };
        game.frame();
        expect(game.orbit.yaw).toBe(0);

        // Un autre bouton tenu ne fait pas tourner non plus.
        game.platform.holdButtons(game.waypointButton);
        game.platform.pointer = { x: 180, y: 100 };
        game.frame();
        expect(game.orbit.yaw).toBe(0);
      });
    });

    describe("zooming", () => {
      const zoomIn = ["ShiftLeft", keyOf(GAME_COMMANDS.zoomCameraIn)];
      const zoomOut = ["ShiftLeft", keyOf(GAME_COMMANDS.zoomCameraOut)];

      it("zooms by a fixed rate per second of key held, without moving the aimed point", () => {
        const game = setup(kind);
        const initial = game.camera.zoom;
        const aimed = game.aimed();
        const distance = game.pose().distance;

        game.hold(0.5, ...zoomIn);
        expect(game.camera.zoom).toBeCloseTo(
          initial * ORBIT_KEY_ZOOM_RATE ** 0.5,
        );
        // Zoomer rapproche la caméra de ce qu'elle regarde.
        expect(game.pose().distance).toBeLessThan(distance);

        game.hold(0.5, ...zoomOut);
        expect(game.camera.zoom).toBeCloseTo(initial);
        expectGroundPoint(game.aimed(), aimed);
      });

      it("keeps the zoom of the keys between its bounds", () => {
        const game = setup(kind);

        game.hold(60, ...zoomIn);
        expect(game.camera.zoom).toBe(ORBIT_MAX_ZOOM);

        game.hold(60, ...zoomOut);
        expect(game.camera.zoom).toBe(ORBIT_MIN_ZOOM);
      });

      it("zooms by a fixed factor per notch of the wheel: away from the player to come closer", () => {
        const game = setup(kind);
        const initial = game.camera.zoom;

        game.platform.wheel(-1);
        game.frame();
        expect(game.camera.zoom).toBeCloseTo(initial * ORBIT_WHEEL_ZOOM);

        // Vers soi, on s'éloigne ; les crans d'une même frame s'ajoutent.
        game.platform.wheel(1);
        game.platform.wheel(1);
        game.frame();
        expect(game.camera.zoom).toBeCloseTo(initial / ORBIT_WHEEL_ZOOM);

        // La molette est consommée : la frame suivante ne zoome plus.
        game.frame();
        expect(game.camera.zoom).toBeCloseTo(initial / ORBIT_WHEEL_ZOOM);
      });

      it("keeps the zoom of the wheel between its bounds", () => {
        const game = setup(kind);

        game.platform.wheel(-1000);
        game.frame();
        expect(game.camera.zoom).toBe(ORBIT_MAX_ZOOM);

        game.platform.wheel(1000);
        game.frame();
        expect(game.camera.zoom).toBe(ORBIT_MIN_ZOOM);
      });
    });

    describe("moving the aimed point", () => {
      const seconds = 0.05;
      /** Chemin fait par le point visé en `seconds`, à ce zoom. */
      const stepAt = (game: ReturnType<typeof setup>): number =>
        orbitDistance(game.camera.zoom, game.display) *
        ORBIT_PAN_RATE *
        seconds;

      it("goes right and up as the player sees the map, at yaw 0 as on a flat map", () => {
        const game = setup(kind);
        const start = game.aimed();
        const step = stepAt(game);

        game.hold(seconds, keyOf(GAME_COMMANDS.panCameraRight));
        expectGroundPoint(game.aimed(), { x: start.x + step, z: start.z });

        game.hold(seconds, keyOf(GAME_COMMANDS.panCameraLeft));
        expectGroundPoint(game.aimed(), start);

        // Le haut de l'écran est le haut de la grille : les `z` décroissants.
        game.hold(seconds, keyOf(GAME_COMMANDS.panCameraUp));
        expectGroundPoint(game.aimed(), { x: start.x, z: start.z - step });

        game.hold(seconds, keyOf(GAME_COMMANDS.panCameraDown));
        expectGroundPoint(game.aimed(), start);
      });

      it("follows the screen: after a quarter turn, right no longer goes the same way on the map", () => {
        const game = setup(kind);
        game.orbit.yaw = QUARTER_TURN;
        const start = game.aimed();
        const step = stepAt(game);

        game.hold(seconds, keyOf(GAME_COMMANDS.panCameraRight));
        expectGroundPoint(game.aimed(), { x: start.x, z: start.z - step });

        game.lookAt(start);
        game.hold(seconds, keyOf(GAME_COMMANDS.panCameraUp));
        expectGroundPoint(game.aimed(), { x: start.x - step, z: start.z });
      });

      it("goes no faster on a diagonal than along one axis", () => {
        const game = setup(kind);
        const start = game.aimed();
        const step = stepAt(game);

        game.hold(
          seconds,
          keyOf(GAME_COMMANDS.panCameraRight),
          keyOf(GAME_COMMANDS.panCameraUp),
        );

        expect(distanceBetween(start, game.aimed())).toBeCloseTo(step);
      });

      it("goes along the screen axes of the camera, whatever the yaw", () => {
        const game = setup(kind);
        game.orbit.yaw = 0.7;
        const { up, right } = orbitScreenAxes(game.orbit.yaw);
        const start = game.aimed();
        const step = stepAt(game);

        game.hold(seconds, keyOf(GAME_COMMANDS.panCameraRight));
        expectGroundPoint(game.aimed(), {
          x: start.x + right.x * step,
          z: start.z + right.z * step,
        });

        game.lookAt(start);
        game.hold(seconds, keyOf(GAME_COMMANDS.panCameraUp));
        expectGroundPoint(game.aimed(), {
          x: start.x + up.x * step,
          z: start.z + up.z * step,
        });
      });

      it("moves at a speed proportional to the distance of the camera", () => {
        const game = setup(kind);
        const start = game.aimed();

        game.camera.zoom = 1;
        const farDistance = game.pose().distance;
        game.hold(seconds, keyOf(GAME_COMMANDS.panCameraRight));
        const far = distanceBetween(start, game.aimed());

        game.lookAt(start);
        game.camera.zoom = 2;
        const nearDistance = game.pose().distance;
        game.hold(seconds, keyOf(GAME_COMMANDS.panCameraRight));
        const near = distanceBetween(start, game.aimed());

        expect(far).toBeGreaterThan(0);
        expect(far / near).toBeCloseTo(farDistance / nearDistance);
        expect(far).toBeCloseTo(farDistance * ORBIT_PAN_RATE * seconds);
      });

      it("keeps the aimed point on the map, up to its edges", () => {
        const game = setup(kind);

        game.hold(
          60,
          keyOf(GAME_COMMANDS.panCameraLeft),
          keyOf(GAME_COMMANDS.panCameraUp),
        );
        expectGroundPoint(game.aimed(), { x: 0, z: 0 });

        game.hold(
          60,
          keyOf(GAME_COMMANDS.panCameraRight),
          keyOf(GAME_COMMANDS.panCameraDown),
        );
        expectGroundPoint(game.aimed(), {
          x: game.extent.width,
          z: game.extent.height,
        });
      });

      it("keeps the aimed point on the map when the camera has turned", () => {
        const game = setup(kind);
        game.orbit.yaw = 2.1;

        for (const command of [
          GAME_COMMANDS.panCameraRight,
          GAME_COMMANDS.panCameraUp,
          GAME_COMMANDS.panCameraLeft,
          GAME_COMMANDS.panCameraDown,
        ]) {
          game.hold(60, keyOf(command));
          const { x, z } = game.aimed();

          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(game.extent.width);
          expect(z).toBeGreaterThanOrEqual(0);
          expect(z).toBeLessThanOrEqual(game.extent.height);
        }
      });
    });

    describe("focusing a cell", () => {
      it("glides to the centre of the clicked cell over several frames, then stops", () => {
        const game = setup(kind);
        const goal = game.groundOf(FAR_CELL.x, FAR_CELL.y);
        const start = game.aimed();
        game.aimEverywhereAt(FAR_CELL);

        game.focusClick();
        game.frame();

        // Elle est partie, sans y être d'un coup.
        let remaining = distanceBetween(game.aimed(), goal);
        expect(game.orbit.glideTo).not.toBeNull();
        expect(remaining).toBeGreaterThan(0);
        expect(remaining).toBeLessThan(distanceBetween(start, goal));

        // Chaque frame la rapproche, jusqu'à l'arrivée.
        let frames = 1;
        while (game.orbit.glideTo !== null && frames < 1000) {
          game.frame();
          frames++;
          const next = distanceBetween(game.aimed(), goal);
          expect(next).toBeLessThan(remaining);
          remaining = next;
        }
        expect(frames).toBeGreaterThan(2);
        expect(game.orbit.glideTo).toBeNull();
        expectGroundPoint(game.aimed(), goal);

        // Arrivée : elle n'en bouge plus.
        game.frame();
        expectGroundPoint(game.aimed(), goal);
      });

      it("does most of the way in the time a glide is meant to take", () => {
        const game = setup(kind);
        const goal = game.groundOf(FAR_CELL.x, FAR_CELL.y);
        const whole = distanceBetween(game.aimed(), goal);
        game.aimEverywhereAt(FAR_CELL);

        game.focusClick();
        game.frame(ORBIT_GLIDE_SECONDS);

        const remaining = distanceBetween(game.aimed(), goal);
        expect(remaining).toBeGreaterThan(0);
        expect(remaining).toBeLessThan(whole / 2);
      });

      it("neither turns nor zooms the camera on the way", () => {
        const game = setup(kind);
        game.orbit.yaw = 0.7;
        const zoom = game.camera.zoom;
        game.aimEverywhereAt(FAR_CELL);

        game.focusClick();
        for (let frame = 0; frame < 10; frame++) game.frame();

        expect(game.orbit.yaw).toBe(0.7);
        expect(game.camera.zoom).toBe(zoom);
      });

      it("aims the click through the picking of the map: flat by default", () => {
        const game = setup(kind);
        game.frame();
        const click = game.flatScreenOf(CELL.x, CELL.y);

        game.focusClick(click.x, click.y);
        game.arrive();

        expectGroundPoint(game.aimed(), game.groundOf(CELL.x, CELL.y));
      });

      it("aims the click through the picking a display has installed instead", () => {
        const game = setup(kind);
        game.frame();
        const click = game.flatScreenOf(CELL.x, CELL.y);
        const asked: Array<{ x: number; y: number }> = [];
        game.world.resources.set(MapPickingResource, {
          cellAt: (x, y) => {
            asked.push({ x, y });
            return FAR_CELL;
          },
        });

        game.focusClick(click.x, click.y);
        game.arrive();

        // La visée reçoit le point du clic, et c'est sa case qui est regardée.
        expect(asked).toEqual([click]);
        expectGroundPoint(game.aimed(), game.groundOf(FAR_CELL.x, FAR_CELL.y));
      });

      it("goes to the last cell clicked in the frame", () => {
        const game = setup(kind);
        game.frame();
        const first = game.flatScreenOf(CELL.x, CELL.y);
        const last = game.flatScreenOf(FAR_CELL.x, FAR_CELL.y);

        game.focusClick(first.x, first.y);
        game.focusClick(last.x, last.y);
        game.arrive();

        expectGroundPoint(game.aimed(), game.groundOf(FAR_CELL.x, FAR_CELL.y));
      });

      it("ignores a click on the interface", () => {
        const game = setup(kind);
        const camera = { ...game.camera };
        game.aimEverywhereAt(FAR_CELL);
        game.hoverPanel(true);

        game.focusClick();
        game.frame();

        expect(game.orbit.glideTo).toBeNull();
        expect(game.camera).toEqual(camera);
      });

      it("ignores a click off the map", () => {
        const game = setup(kind);
        game.frame();
        const camera = { ...game.camera };
        const outside = game.flatScreenOf(WIDTH + 1, 0);

        game.focusClick(outside.x, outside.y);
        game.frame();

        expect(game.orbit.glideTo).toBeNull();
        expect(game.camera).toEqual(camera);
      });

      it("ignores a click of another button", () => {
        const game = setup(kind);
        game.aimEverywhereAt(FAR_CELL);

        game.platform.press(10, 10, game.waypointButton);
        game.platform.press(10, 10, game.dragButton);
        game.frame();

        expect(game.orbit.glideTo).toBeNull();
      });

      it("leaves the click to the card while one is selected", () => {
        const game = setup(kind);
        const camera = { ...game.camera };
        const aim = { armed: true };
        game.world.resources.add(PlacementAimResource, aim as PlacementAim);
        game.aimEverywhereAt(FAR_CELL);

        game.focusClick();
        game.frame();
        expect(game.orbit.glideTo).toBeNull();
        expect(game.camera).toEqual(camera);

        // Plus de carte sélectionnée : le même clic désigne la case.
        aim.armed = false;
        game.focusClick();
        game.frame();
        expect(game.orbit.glideTo).not.toBeNull();
      });

      it("stops gliding as soon as the player moves the camera", () => {
        const game = setup(kind);
        const seconds = 0.05;
        game.aimEverywhereAt(FAR_CELL);
        game.focusClick();
        game.frame();
        const interrupted = game.aimed();
        const step =
          orbitDistance(game.camera.zoom, game.display) *
          ORBIT_PAN_RATE *
          seconds;

        game.hold(seconds, keyOf(GAME_COMMANDS.panCameraDown));

        // Seule la touche a déplacé la caméra, et le glissement est oublié.
        expect(game.orbit.glideTo).toBeNull();
        expectGroundPoint(game.aimed(), {
          x: interrupted.x,
          z: interrupted.z + step,
        });
        const released = game.aimed();
        game.frame();
        expectGroundPoint(game.aimed(), released);
      });
    });

    describe("framing the start", () => {
      it("faces a cell of the selected player as soon as the map has arrived", () => {
        const game = setup(kind);
        game.selectPlayer(PLAYER_ID);
        game.spawn({ ...CELL, x: 15, y: 2, playerId: OTHER_PLAYER_ID });
        game.spawn(CELL);

        game.frame();

        // Elle s'y place d'un coup, sans glisser.
        expectGroundPoint(game.aimed(), game.groundOf(CELL.x, CELL.y));
        expect(game.orbit).toMatchObject({ framed: true, glideTo: null });
      });

      it("prefers the player's spawn to any other of their cells", () => {
        const game = setup(kind);
        const spawn = {
          ...CELL,
          x: 14,
          y: 7,
          essenceId: SPAWN_FIXTURE.essenceId,
        };
        game.selectPlayer(PLAYER_ID);
        // Une partie rejointe en cours : le joueur a déjà des plantes.
        game.spawn(CELL);
        game.spawn(spawn);
        game.spawn({ ...CELL, x: 5, y: 2 });

        game.frame();

        expectGroundPoint(game.aimed(), game.groundOf(spawn.x, spawn.y));
      });

      it("takes its place only once", () => {
        const game = setup(kind);
        game.selectPlayer(PLAYER_ID);
        game.spawn(CELL);
        game.frame();
        const elsewhere = game.groundOf(FAR_CELL.x, FAR_CELL.y);

        game.lookAt(elsewhere);
        game.spawn({ ...CELL, x: 10, y: 6 });
        game.frame();

        expectGroundPoint(game.aimed(), elsewhere);
      });

      it("waits for the map before taking its place", () => {
        const game = setup(kind);
        const center = game.aimed();
        game.selectPlayer(PLAYER_ID);

        game.frame();
        expect(game.orbit.framed).toBe(false);
        expectGroundPoint(game.aimed(), center);

        game.spawn(CELL);
        game.frame();
        expect(game.orbit.framed).toBe(true);
        expectGroundPoint(game.aimed(), game.groundOf(CELL.x, CELL.y));
      });

      it("stays on the centre of the map when the selected player has no cell", () => {
        const game = setup(kind);
        game.selectPlayer(PLAYER_ID);
        game.spawn({ ...CELL, playerId: OTHER_PLAYER_ID });

        game.frame();

        expectGroundPoint(game.aimed(), {
          x: game.extent.width / 2,
          z: game.extent.height / 2,
        });
        expect(game.orbit.framed).toBe(true);
      });

      it("stays on the centre of the map when no player is selected", () => {
        const game = setup(kind);
        game.spawn(CELL);

        game.frame();

        expectGroundPoint(game.aimed(), {
          x: game.extent.width / 2,
          z: game.extent.height / 2,
        });
        expect(game.orbit.framed).toBe(true);
      });
    });
  },
);
