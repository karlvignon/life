import { describe, expect, it } from "vitest";
import { createMapDisplay } from "../../Core/Display/createMapDisplay";
import type { MapCamera } from "../Resources/MapCamera.resource";
import type { MapOrbit } from "../Resources/MapOrbit.resource";
import {
  ORBIT_DISTANCE_CELLS,
  ORBIT_INITIAL_ZOOM,
  ORBIT_MAX_ZOOM,
  ORBIT_MIN_ZOOM,
  ORBIT_TILT,
  orbitDistance,
  orbitPose,
  orbitScreenAxes,
  type GroundPoint,
  type OrbitPose,
} from "./OrbitCamera";

const CELL_SIZE = 16;
const QUARTER_TURN = Math.PI / 2;
/** Des angles quelconques, dont des négatifs et plus d'un tour. */
const YAWS = [0, 0.7, QUARTER_TURN, Math.PI, -2.3, 7.5];
const CAMERA: MapCamera = { centerX: 7, centerY: 4.5, zoom: 1 };

function orbitAt(yaw: number): MapOrbit {
  return { yaw, glideTo: null, framed: true };
}

/** De la caméra à son point visé : le sens où elle regarde. */
function sightOf({ position, target }: OrbitPose) {
  return {
    x: target.x - position.x,
    y: -position.y,
    z: target.z - position.z,
  };
}

function expectGroundPoint(actual: GroundPoint, expected: GroundPoint): void {
  expect(actual.x).toBeCloseTo(expected.x, 9);
  expect(actual.z).toBeCloseTo(expected.z, 9);
}

describe.each(["square", "hex"] as const)(
  "orbitPose, on a map of %s cells",
  (kind) => {
    const display = createMapDisplay(kind, CELL_SIZE);

    it("aims at the point of the map the camera is centred on", () => {
      const { target } = orbitPose(CAMERA, orbitAt(0.7), display);

      expectGroundPoint(target, {
        x: CAMERA.centerX * display.pitch.x,
        z: CAMERA.centerY * display.pitch.y,
      });
    });

    it("aims at the centre of a cell when the camera is centred on it", () => {
      // Une ligne impaire : décalée d'une demi-case en cases hexagonales.
      const center = display.cellCenter(5, 3);
      const camera = {
        ...CAMERA,
        centerX: center.x / display.pitch.x,
        centerY: center.y / display.pitch.y,
      };

      const { target } = orbitPose(camera, orbitAt(0), display);

      expectGroundPoint(target, { x: center.x, z: center.y });
    });

    it("stands at yaw 0 on the side of the growing z, and looks toward the decreasing z", () => {
      const pose = orbitPose(CAMERA, orbitAt(0), display);

      expect(pose.position.x).toBeCloseTo(pose.target.x, 9);
      expect(pose.position.z).toBeGreaterThan(pose.target.z);
      expect(pose.position.y).toBeGreaterThan(0);
      expect(sightOf(pose).z).toBeLessThan(0);
    });

    it("goes to the right of its target as the yaw grows", () => {
      const pose = orbitPose(CAMERA, orbitAt(QUARTER_TURN), display);

      expect(pose.position.x).toBeGreaterThan(pose.target.x);
      expect(pose.position.z).toBeCloseTo(pose.target.z, 9);
    });

    it("stays at the orbit distance from its target, whatever the yaw", () => {
      for (const yaw of YAWS) {
        const pose = orbitPose(CAMERA, orbitAt(yaw), display);
        const sight = sightOf(pose);

        expect(pose.distance).toBe(orbitDistance(CAMERA.zoom, display));
        expect(Math.hypot(sight.x, sight.y, sight.z)).toBeCloseTo(
          pose.distance,
          9,
        );
      }
    });

    it("keeps the same tilt above the ground, whatever the yaw and the zoom", () => {
      for (const yaw of YAWS) {
        for (const zoom of [
          ORBIT_MIN_ZOOM,
          ORBIT_INITIAL_ZOOM,
          ORBIT_MAX_ZOOM,
        ]) {
          const pose = orbitPose({ ...CAMERA, zoom }, orbitAt(yaw), display);
          const sight = sightOf(pose);

          expect(
            Math.atan2(pose.position.y, Math.hypot(sight.x, sight.z)),
          ).toBeCloseTo(ORBIT_TILT, 9);
        }
      }
    });

    it("comes closer when zooming in, in proportion", () => {
      const far = orbitPose({ ...CAMERA, zoom: 1 }, orbitAt(0.7), display);
      const near = orbitPose({ ...CAMERA, zoom: 2 }, orbitAt(0.7), display);

      expect(far.distance).toBeCloseTo(ORBIT_DISTANCE_CELLS * CELL_SIZE, 9);
      expect(near.distance).toBeCloseTo(far.distance / 2, 9);
      expect(near.position.y).toBeCloseTo(far.position.y / 2, 9);
      // Le point visé ne bouge pas : seule la caméra s'en approche.
      expectGroundPoint(near.target, far.target);
    });

    it("looks along the up axis of the screen, whatever the yaw", () => {
      for (const yaw of YAWS) {
        const sight = sightOf(orbitPose(CAMERA, orbitAt(yaw), display));
        const onGround = Math.hypot(sight.x, sight.z);

        expectGroundPoint(orbitScreenAxes(yaw).up, {
          x: sight.x / onGround,
          z: sight.z / onGround,
        });
      }
    });

    it("scales with the unit of the display", () => {
      const unit = orbitPose(CAMERA, orbitAt(0.7), createMapDisplay(kind, 1));
      const pose = orbitPose(CAMERA, orbitAt(0.7), display);

      expect(pose.distance).toBeCloseTo(unit.distance * CELL_SIZE, 9);
      expect(pose.position.x).toBeCloseTo(unit.position.x * CELL_SIZE, 9);
      expect(pose.position.y).toBeCloseTo(unit.position.y * CELL_SIZE, 9);
      expect(pose.position.z).toBeCloseTo(unit.position.z * CELL_SIZE, 9);
    });
  },
);

describe("orbitPose, whatever the shape of the cells", () => {
  it("stands at the same place around its target on square and hexagonal cells", () => {
    const [square, hex] = (["square", "hex"] as const).map((kind) =>
      orbitPose(
        { ...CAMERA, zoom: 1.7 },
        orbitAt(0.7),
        createMapDisplay(kind, CELL_SIZE),
      ),
    );

    // Seul le point visé dépend du pas des cases : la caméra se place autour
    // de lui à une distance comptée en tailles de case, la même pour les deux.
    expect(hex!.distance).toBeCloseTo(square!.distance, 9);
    expect(sightOf(hex!).x).toBeCloseTo(sightOf(square!).x, 9);
    expect(sightOf(hex!).y).toBeCloseTo(sightOf(square!).y, 9);
    expect(sightOf(hex!).z).toBeCloseTo(sightOf(square!).z, 9);
  });
});

describe("orbitScreenAxes", () => {
  it("points up the grid and to its right at yaw 0, as on a flat map", () => {
    const { up, right } = orbitScreenAxes(0);

    expectGroundPoint(up, { x: 0, z: -1 });
    expectGroundPoint(right, { x: 1, z: 0 });
  });

  it("gives two directions of length 1, at right angles", () => {
    for (const yaw of YAWS) {
      const { up, right } = orbitScreenAxes(yaw);

      expect(Math.hypot(up.x, up.z)).toBeCloseTo(1, 9);
      expect(Math.hypot(right.x, right.z)).toBeCloseTo(1, 9);
      expect(up.x * right.x + up.z * right.z).toBeCloseTo(0, 9);
    }
  });

  it("keeps right on the right-hand side of who looks along up", () => {
    for (const yaw of YAWS) {
      const { up, right } = orbitScreenAxes(yaw);

      // Produit vectoriel du regard (up.x, 0, up.z) par la verticale
      // (0, 1, 0) : la droite d'une caméra qui a la tête en haut.
      expectGroundPoint(right, { x: -up.z, z: up.x });
    }
  });

  it("turns with the yaw: after a quarter turn, right is where up was", () => {
    for (const yaw of YAWS) {
      const before = orbitScreenAxes(yaw);
      const after = orbitScreenAxes(yaw + QUARTER_TURN);

      expectGroundPoint(after.right, before.up);
      expectGroundPoint(orbitScreenAxes(yaw + 4 * QUARTER_TURN).up, before.up);
    }
  });
});

describe("orbit camera settings", () => {
  it("starts between the zoom bounds, tilted between the ground and the vertical", () => {
    expect(ORBIT_MIN_ZOOM).toBeGreaterThan(0);
    expect(ORBIT_INITIAL_ZOOM).toBeGreaterThanOrEqual(ORBIT_MIN_ZOOM);
    expect(ORBIT_INITIAL_ZOOM).toBeLessThanOrEqual(ORBIT_MAX_ZOOM);
    expect(ORBIT_TILT).toBeGreaterThan(0);
    expect(ORBIT_TILT).toBeLessThan(QUARTER_TURN);
  });
});
