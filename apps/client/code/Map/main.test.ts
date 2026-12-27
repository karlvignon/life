import { describe, expect, it } from "vitest";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  installMapState,
  MAP_SYSTEMS,
  MapCameraResource,
  MapOrbitResource,
  MapPickingResource,
  MapViewportResource,
  registerMapExtraction,
  type MapConfig,
} from "./main";
import { CameraInputSystem } from "./Systems/CameraInput.system";
import { ORBIT_INITIAL_ZOOM } from "./Utilities/OrbitCamera";

const WIDTH = 8;
const HEIGHT = 6;
const FLAT_CAMERA_INPUT = new CameraInputSystem().name;

function setup(config?: MapConfig) {
  const runtime = new GameRuntime();
  installMapState(runtime.world, WIDTH, HEIGHT, config?.gridKind);
  registerMapExtraction(runtime, config);
  return {
    runtime,
    resources: runtime.world.resources,
    order: runtime.scheduler.getExecutionOrder(),
  };
}

describe("registerMapExtraction", () => {
  it.each([undefined, {}, { camera: "flat" }] as const)(
    "looks at the map flat unless asked otherwise (config: %o)",
    (config) => {
      const { resources, runtime } = setup(config);

      expect(resources.has(MapOrbitResource)).toBe(false);
      expect(runtime.scheduler.hasSystem(FLAT_CAMERA_INPUT)).toBe(true);
      expect(runtime.scheduler.hasSystem(MAP_SYSTEMS.orbitCameraInput)).toBe(
        false,
      );
      // À plat, la carte démarre à sa taille : une case fait `cellSize`.
      expect(resources.get(MapCameraResource).zoom).toBe(1);
    },
  );

  it.each(["square", "hex"] as const)(
    "puts the camera in orbit around the centre of a map of %s cells when asked",
    (gridKind) => {
      const { resources, runtime, order } = setup({
        camera: "orbit",
        gridKind,
      });
      const { display } = resources.get(MapViewportResource);
      const extent = display.mapSize({ width: WIDTH, height: HEIGHT });

      expect(resources.get(MapOrbitResource)).toEqual({
        yaw: 0,
        glideTo: null,
        framed: false,
      });
      expect(runtime.scheduler.hasSystem(FLAT_CAMERA_INPUT)).toBe(false);
      // La caméra bouge avant que la carte soit placée à l'écran.
      expect(order).toContain(MAP_SYSTEMS.orbitCameraInput);
      expect(order.indexOf(MAP_SYSTEMS.orbitCameraInput)).toBeLessThan(
        order.indexOf(MAP_SYSTEMS.gridLayout),
      );
      const camera = resources.get(MapCameraResource);
      expect(camera.zoom).toBe(ORBIT_INITIAL_ZOOM);
      expect(camera.centerX * display.pitch.x).toBeCloseTo(extent.width / 2);
      expect(camera.centerY * display.pitch.y).toBeCloseTo(extent.height / 2);
    },
  );

  it("aims flat with either camera, until a display installs its own picking", () => {
    for (const camera of ["flat", "orbit"] as const) {
      const { resources } = setup({ camera });
      const { display } = resources.get(MapViewportResource);
      const center = display.cellCenter(2, 3);

      // Le viewport d'origine n'a ni décalage ni agrandissement.
      expect(
        resources.get(MapPickingResource).cellAt(center.x, center.y),
      ).toEqual({ x: 2, y: 3 });
    }
  });

  it("sizes a cell as the config asks: the unit of the scene for a map in volume", () => {
    const { resources } = setup({ camera: "orbit", cellSize: 1 });

    expect(resources.get(MapViewportResource)).toMatchObject({ cellSize: 1 });
    expect(resources.get(MapViewportResource).display.cellSize).toBe(1);
  });
});
