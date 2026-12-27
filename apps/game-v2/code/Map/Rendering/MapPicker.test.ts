import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import type {
  CellVisualState,
  MapRenderUpdate,
} from "@/client/code/Map/Types/Render.type";
import {
  orbitPose,
  orbitScreenAxes,
} from "@/client/code/Map/Utilities/OrbitCamera";
import { livingCellVisualState } from "@/client/code/Map/Utilities/RenderState";
import { fixtureShape, plantSide } from "./CellShape";
import { CellsRenderer } from "./Cells.renderer";
import { MapPicker } from "./MapPicker";

const GRID = { width: 14, height: 12 };
const CELL_SIZE = 1;
const SCREEN = { width: 800, height: 600 };
const YAWS = [0, 0.7, Math.PI / 2 + 0.3, -2.3];

interface Cell {
  readonly x: number;
  readonly y: number;
}

interface ScenePoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function plant({ x, y }: Cell): CellVisualState {
  return livingCellVisualState(x, y, 0x16a34a);
}

function sacredTree({ x, y }: Cell): CellVisualState {
  return livingCellVisualState(x, y, 0x16a34a, 1, 1, null, {
    kind: "sacred-tree",
    essenceColor: 0x16a34a,
    teamColor: null,
  });
}

function update(
  kind: MapRenderUpdate["kind"],
  revision: number,
  ...cells: CellVisualState[]
): MapRenderUpdate {
  return kind === "delta"
    ? { kind, delta: { revision, changedCells: cells } }
    : {
        kind,
        snapshot: {
          revision,
          gridWidth: GRID.width,
          gridHeight: GRID.height,
          cellSize: CELL_SIZE,
          livingCells: cells,
        },
      };
}

/**
 * Une carte en volume sans carte graphique : les maillages des cellules, une
 * caméra en perspective, et la visée par rayon. La caméra est placée comme
 * le fait `map.camera-render` : là où l'orbite la met.
 */
function setup(kind: "square" | "hex") {
  const display = createMapDisplay(kind, CELL_SIZE);
  const cells = new CellsRenderer(display, GRID);
  const screen = { ...SCREEN };
  const camera = new PerspectiveCamera(
    36,
    screen.width / screen.height,
    0.1,
    400,
  );
  const picker = new MapPicker(camera, display, GRID, cells, () => screen);

  const game = {
    display,
    cells,
    picker,
    screen,
    extent: display.mapSize(GRID),
    /** Regarde le centre de cette case, de cet angle et à ce zoom. */
    lookAt(cell: Cell, { yaw = 0, zoom = 1 } = {}) {
      const center = display.cellCenter(cell.x, cell.y);
      const pose = orbitPose(
        {
          centerX: center.x / display.pitch.x,
          centerY: center.y / display.pitch.y,
          zoom,
        },
        { yaw, glideTo: null, framed: true },
        display,
      );
      camera.position.set(pose.position.x, pose.position.y, pose.position.z);
      camera.lookAt(pose.target.x, 0, pose.target.z);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      return pose;
    },
    /** Point du sol au centre de cette case. */
    groundOf(cell: Cell): ScenePoint {
      const center = display.cellCenter(cell.x, cell.y);
      return { x: center.x, y: 0, z: center.y };
    },
    /** Point de l'écran où la caméra montre ce point de la scène. */
    screenOf(point: ScenePoint) {
      const projected = new Vector3(point.x, point.y, point.z).project(camera);
      return {
        x: ((projected.x + 1) / 2) * screen.width,
        y: ((1 - projected.y) / 2) * screen.height,
      };
    },
    /** Case visée par le point de l'écran qui montre ce point de la scène. */
    pick(point: ScenePoint) {
      const { x, y } = game.screenOf(point);
      return picker.cellAt(x, y);
    },
  };
  return game;
}

describe.each(["square", "hex"] as const)(
  "MapPicker, on a map of %s cells",
  (kind) => {
    it("aims, from the centre of the screen, at the cell the camera looks at", () => {
      const game = setup(kind);

      for (const cell of [
        { x: 7, y: 6 },
        // Ligne impaire : décalée d'une demi-case en cases hexagonales.
        { x: 3, y: 5 },
        { x: 0, y: 0 },
        { x: GRID.width - 1, y: GRID.height - 1 },
      ]) {
        for (const yaw of YAWS) {
          for (const zoom of [0.6, 1, 2.5]) {
            game.lookAt(cell, { yaw, zoom });

            expect(
              game.picker.cellAt(SCREEN.width / 2, SCREEN.height / 2),
            ).toEqual(cell);
          }
        }
      }
    });

    it("aims at every cell where the scene shows its slab", () => {
      const game = setup(kind);
      let seen = 0;

      for (const yaw of YAWS) {
        game.lookAt({ x: 7, y: 6 }, { yaw });
        for (let y = 0; y < GRID.height; y++) {
          for (let x = 0; x < GRID.width; x++) {
            const point = game.screenOf(game.groundOf({ x, y }));
            const onScreen =
              point.x >= 0 &&
              point.x <= SCREEN.width &&
              point.y >= 0 &&
              point.y <= SCREEN.height;
            if (!onScreen) continue;
            seen++;

            expect(game.picker.cellAt(point.x, point.y)).toEqual({ x, y });
          }
        }
      }
      // La caméra voit bien une bonne part de la carte : le test n'est pas vide.
      expect(seen).toBeGreaterThan((GRID.width * GRID.height) / 2);
    });

    it("aims at the cell of a plant through its cube, even over the slab of the cell behind", () => {
      const game = setup(kind);
      const yaw = 0.4;
      const planted = { x: 7, y: 6 };
      game.lookAt({ x: 7, y: 8 }, { yaw, zoom: 2 });
      const ground = game.groundOf(planted);
      const side = plantSide(CELL_SIZE, 1);
      const { up } = orbitScreenAxes(yaw);
      // Un point du dessus du cube, vers son bord du fond.
      const onCube = {
        x: ground.x + up.x * side * 0.4,
        y: side,
        z: ground.z + up.z * side * 0.4,
      };

      // Sans la plante, ce point de l'écran montre le sol d'une autre case.
      const behind = game.pick(onCube);
      expect(behind).not.toBeNull();
      expect(behind).not.toEqual(planted);

      game.cells.applyUpdate(update("full", 1, plant(planted)));
      expect(game.pick(onCube)).toEqual(planted);
      // Le sol à côté du cube reste celui de sa case.
      expect(game.pick(game.groundOf({ x: 9, y: 6 }))).toEqual({ x: 9, y: 6 });
    });

    it("aims at the cell of a fixture through its cone", () => {
      const game = setup(kind);
      const rooted = { x: 6, y: 5 };
      game.lookAt({ x: 6, y: 7 }, { yaw: -0.5, zoom: 2 });
      const { height } = fixtureShape("sacred-tree", CELL_SIZE);
      // Sur l'axe du cône, près de sa pointe.
      const onCone = { ...game.groundOf(rooted), y: height * 0.8 };

      const behind = game.pick(onCone);
      expect(behind).not.toBeNull();
      expect(behind).not.toEqual(rooted);

      game.cells.applyUpdate(update("full", 1, sacredTree(rooted)));
      expect(game.pick(onCone)).toEqual(rooted);
    });

    it("aims at a plant born later, far from the first ones", () => {
      const game = setup(kind);
      const yaw = 0.4;
      const born = { x: 11, y: 9 };
      game.lookAt({ x: 7, y: 6 }, { yaw });
      const ground = game.groundOf(born);
      const side = plantSide(CELL_SIZE, 1);
      const { up } = orbitScreenAxes(yaw);
      const onCube = {
        x: ground.x + up.x * side * 0.4,
        y: side,
        z: ground.z + up.z * side * 0.4,
      };
      game.cells.applyUpdate(update("full", 1, plant({ x: 1, y: 1 })));
      // La visée a déjà mesuré ce que les plantes occupent.
      expect(game.pick(onCube)).not.toEqual(born);

      game.cells.applyUpdate(update("delta", 2, plant(born)));

      expect(game.pick(onCube)).toEqual(born);
    });

    it("no longer aims at a plant that died", () => {
      const game = setup(kind);
      const yaw = 0.4;
      const planted = { x: 7, y: 6 };
      game.lookAt({ x: 7, y: 8 }, { yaw, zoom: 2 });
      const ground = game.groundOf(planted);
      const side = plantSide(CELL_SIZE, 1);
      const { up } = orbitScreenAxes(yaw);
      const onCube = {
        x: ground.x + up.x * side * 0.4,
        y: side,
        z: ground.z + up.z * side * 0.4,
      };
      const behind = game.pick(onCube);
      game.cells.applyUpdate(
        update("full", 1, plant(planted), plant({ x: 2, y: 2 })),
      );

      game.cells.applyUpdate(
        update("delta", 2, { ...plant(planted), alive: false }),
      );

      expect(game.pick(onCube)).toEqual(behind);
    });

    it("aims at nothing off the map, on any side", () => {
      const game = setup(kind);
      const { width, height } = game.extent;

      game.lookAt({ x: 0, y: 0 }, { yaw: 0.7 });
      expect(game.pick({ x: -2, y: 0, z: height / 2 })).toBeNull();
      expect(game.pick({ x: width / 2, y: 0, z: -2 })).toBeNull();

      game.lookAt({ x: GRID.width - 1, y: GRID.height - 1 }, { yaw: 0.7 });
      expect(game.pick({ x: width + 2, y: 0, z: height / 2 })).toBeNull();
      expect(game.pick({ x: width / 2, y: 0, z: height + 2 })).toBeNull();
    });

    it("aims at nothing above the horizon, where no ground is shown", () => {
      const game = setup(kind);
      game.lookAt({ x: 7, y: 6 });

      expect(
        game.picker.cellAt(SCREEN.width / 2, -100 * SCREEN.height),
      ).toBeNull();
    });

    it("aims at nothing while the game surface has no size", () => {
      const game = setup(kind);
      game.lookAt({ x: 7, y: 6 });

      game.screen.width = 0;

      expect(game.picker.cellAt(0, SCREEN.height / 2)).toBeNull();
    });
  },
);

describe("the orbit pose, seen by the camera of the scene", () => {
  it("shows its right axis toward the right of the screen and its up axis toward the top", () => {
    const game = setup("square");

    for (const yaw of YAWS) {
      const { target } = game.lookAt({ x: 7, y: 6 }, { yaw });
      const { up, right } = orbitScreenAxes(yaw);
      const centre = game.screenOf({ x: target.x, y: 0, z: target.z });
      const toTheRight = game.screenOf({
        x: target.x + right.x * 2,
        y: 0,
        z: target.z + right.z * 2,
      });
      const upward = game.screenOf({
        x: target.x + up.x * 2,
        y: 0,
        z: target.z + up.z * 2,
      });

      expect(centre.x).toBeCloseTo(SCREEN.width / 2, 3);
      expect(centre.y).toBeCloseTo(SCREEN.height / 2, 3);
      expect(toTheRight.x).toBeGreaterThan(centre.x);
      expect(toTheRight.y).toBeCloseTo(centre.y, 3);
      expect(upward.y).toBeLessThan(centre.y);
      expect(upward.x).toBeCloseTo(centre.x, 3);
    }
  });
});
