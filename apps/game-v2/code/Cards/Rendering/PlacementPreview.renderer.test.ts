import { InstancedMesh, Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { PlacementPreview } from "@/client/code/Cards/Utilities/CardPlacement";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import { POISON_POWER, SILENCER_POWER } from "@/shared/content/cards/CardPower";
import { createMapGrid } from "@/shared/content/map/mapGrid";
import { PlacementPreviewRenderer } from "./PlacementPreview.renderer";

const ESSENCE = {
  color: 0x33aa55,
} as PlacementPreview["cells"][number]["essence"];

function preview(
  cells: ReadonlyArray<{ x: number; y: number }>,
  rotation = 0,
): PlacementPreview {
  const xs = cells.map(({ x }) => x);
  const ys = cells.map(({ y }) => y);
  return {
    origin: { x: Math.min(...xs), y: Math.min(...ys) },
    rotation,
    bounds: {
      width: Math.max(...xs) - Math.min(...xs) + 1,
      height: Math.max(...ys) - Math.min(...ys) + 1,
    },
    cells: cells.map((cell) => ({ ...cell, essence: ESSENCE, behaviors: [] })),
    behaviors: [],
    graft: null,
  };
}

/** Positions au sol (x, z) des cubes montrés. */
function cubePositions(renderer: PlacementPreviewRenderer) {
  const cubes = renderer.object.children.find(
    (child): child is InstancedMesh => child instanceof InstancedMesh,
  )!;
  const matrix = new Matrix4();
  const position = new Vector3();
  return Array.from({ length: renderer.cubeCount }, (_, index) => {
    cubes.getMatrixAt(index, matrix);
    position.setFromMatrixPosition(matrix);
    return { x: position.x, y: position.y, z: position.z };
  });
}

describe.each(["square", "hex"] as const)(
  "PlacementPreviewRenderer (%s)",
  (kind) => {
    const display = createMapDisplay(kind, 1);
    const grid = createMapGrid(kind, { width: 12, height: 12 });

    it("shows nothing until a card aims at a cell", () => {
      const renderer = new PlacementPreviewRenderer(display);

      expect(renderer.object.visible).toBe(false);
      expect(renderer.cubeCount).toBe(0);
    });

    it("stands one cube on each cell the card would fill", () => {
      const renderer = new PlacementPreviewRenderer(display);
      const cells = [
        { x: 2, y: 3 },
        { x: 3, y: 3 },
        { x: 2, y: 4 },
      ];

      renderer.sync(preview(cells));

      expect(renderer.object.visible).toBe(true);
      const positions = cubePositions(renderer);
      expect(positions).toHaveLength(cells.length);
      cells.forEach(({ x, y }, index) => {
        const center = display.cellCenter(x, y);
        expect(positions[index]!.x).toBeCloseTo(center.x);
        expect(positions[index]!.z).toBeCloseTo(center.y);
        // Posé sur la dalle, dont le dessus est à la hauteur 0.
        expect(positions[index]!.y).toBe(0);
      });
    });

    it("hides again when the card no longer aims at a cell", () => {
      const renderer = new PlacementPreviewRenderer(display);
      renderer.sync(preview([{ x: 1, y: 1 }]));

      renderer.sync(null);

      expect(renderer.object.visible).toBe(false);
      expect(renderer.cubeCount).toBe(0);
    });

    it("shows a smaller pattern after a larger one without leftovers", () => {
      const renderer = new PlacementPreviewRenderer(display);
      renderer.sync(
        preview([
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 2, y: 0 },
        ]),
      );

      renderer.sync(preview([{ x: 5, y: 5 }]));

      expect(renderer.cubeCount).toBe(1);
    });

    it("makes room for a pattern larger than any shown before", () => {
      const renderer = new PlacementPreviewRenderer(display);
      const cells = Array.from({ length: 100 }, (_, index) => ({
        x: index % 10,
        y: Math.floor(index / 10),
      }));

      renderer.sync(preview(cells));

      const positions = cubePositions(renderer);
      expect(positions).toHaveLength(cells.length);
      const last = display.cellCenter(9, 9);
      expect(positions[cells.length - 1]!.x).toBeCloseTo(last.x);
      expect(positions[cells.length - 1]!.z).toBeCloseTo(last.y);
    });

    it("rings the target of a behavior card in the color of its power", () => {
      const renderer = new PlacementPreviewRenderer(display);
      const aimed = preview([{ x: 4, y: 5 }]);
      const ring = renderer.object.children[2]!;
      renderer.sync(aimed);
      expect(renderer.ringColor).toBeNull();

      for (const power of [POISON_POWER, SILENCER_POWER]) {
        renderer.sync({
          ...aimed,
          graft: {
            power,
            behavior: {
              behaviorId: power.behavior.id,
              inheritanceRemaining: 0,
            },
          },
        });

        expect(renderer.ringColor).toBe(power.behavior.display.color);
        // Rien ne sera posé : ni cube ni sens de pose.
        expect(renderer.cubeCount).toBe(0);
        const center = display.cellCenter(4, 5);
        expect(ring.position.x).toBeCloseTo(center.x);
        expect(ring.position.z).toBeCloseTo(center.y);
      }

      renderer.sync(aimed);
      expect(renderer.ringColor).toBeNull();
      expect(renderer.cubeCount).toBe(1);
    });

    it("points its arrow where the placed cells will face", () => {
      const renderer = new PlacementPreviewRenderer(display);

      for (const rotation of grid.rotations) {
        renderer.sync(preview([{ x: 4, y: 4 }], rotation));

        const forward = display.forwardVector(rotation);
        expect(renderer.arrowDirection.x).toBeCloseTo(forward.x);
        expect(renderer.arrowDirection.z).toBeCloseTo(forward.y);
      }
    });
  },
);
