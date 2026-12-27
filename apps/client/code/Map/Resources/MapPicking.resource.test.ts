import type { GridKind } from "@/shared/content/map/grid";
import { describe, expect, it } from "vitest";
import { World } from "../../Core/ECS/World";
import { installMapResources } from "./installMapResources";
import { flatPicking, MapPickingResource } from "./MapPicking.resource";
import { MapViewportResource } from "./MapViewport.resource";

const WIDTH = 7;
const HEIGHT = 5;
const CELL_SIZE = 16;

/** Une carte à plat, déjà placée à l'écran : décalée et agrandie. */
function setup(kind: GridKind) {
  const world = new World();
  installMapResources(world, WIDTH, HEIGHT, CELL_SIZE, kind);
  const viewport = world.resources.get(MapViewportResource);
  viewport.scale = 1.5;
  viewport.originX = 30;
  viewport.originY = -12;
  return {
    world,
    viewport,
    /** Point de l'écran où le viewport montre le centre de cette case. */
    screenOf(x: number, y: number): [number, number] {
      const center = viewport.display.cellCenter(x, y);
      return [
        viewport.originX + center.x * viewport.scale,
        viewport.originY + center.y * viewport.scale,
      ];
    },
  };
}

describe.each(["square", "hex"] as const)(
  "flatPicking, on a map of %s cells",
  (kind) => {
    it("finds each cell under the screen point where the viewport shows it", () => {
      const { world, screenOf } = setup(kind);
      const picking = flatPicking(world);

      for (let y = 0; y < HEIGHT; y++) {
        for (let x = 0; x < WIDTH; x++) {
          expect(picking.cellAt(...screenOf(x, y))).toEqual({ x, y });
        }
      }
    });

    it("finds no cell off the map, on any side", () => {
      const { world, screenOf } = setup(kind);
      const picking = flatPicking(world);

      for (const [x, y] of [
        [-1, 2],
        [WIDTH, 2],
        [3, -1],
        [3, HEIGHT],
      ] as const) {
        expect(picking.cellAt(...screenOf(x, y))).toBeNull();
      }
    });

    it("follows the viewport of the frame, not the one it was created with", () => {
      const { world, viewport, screenOf } = setup(kind);
      const picking = flatPicking(world);
      const point = screenOf(2, 3);

      // La caméra a bougé de deux colonnes vers la droite depuis.
      viewport.originX -= 2 * viewport.display.pitch.x * viewport.scale;

      expect(picking.cellAt(...point)).toEqual({ x: 4, y: 3 });
    });

    it("is the picking a map starts with", () => {
      const { world, screenOf } = setup(kind);
      const picking = world.resources.get(MapPickingResource);

      expect(picking.cellAt(...screenOf(5, 4))).toEqual({ x: 5, y: 4 });
      expect(picking.cellAt(...screenOf(WIDTH, 4))).toBeNull();
    });
  },
);
