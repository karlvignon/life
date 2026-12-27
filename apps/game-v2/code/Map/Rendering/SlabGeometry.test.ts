import { describe, expect, it } from "vitest";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import { pathBounds } from "@/client/code/Core/Display/MapDisplay";
import { SLAB_GAP, SLAB_THICKNESS } from "./CellShape";
import { createSlabGeometry } from "./SlabGeometry";

/** Sommets de la dalle, avec leur normale. */
function verticesOf(geometry: ReturnType<typeof createSlabGeometry>) {
  const positions = geometry.getAttribute("position");
  const normals = geometry.getAttribute("normal");
  return Array.from({ length: positions.count }, (_, index) => ({
    x: positions.getX(index),
    y: positions.getY(index),
    z: positions.getZ(index),
    normalY: normals.getY(index),
  }));
}

describe.each(["square", "hex"] as const)("the slab of a %s cell", (kind) => {
  describe.each([1, 16])("of size %d", (cellSize) => {
    const display = createMapDisplay(kind, cellSize);
    const geometry = createSlabGeometry(display);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const gap = cellSize * SLAB_GAP;
    const outline = display.outline(0, 0, gap);
    const vertices = verticesOf(geometry);

    it("has its top at height 0 and goes down by its thickness", () => {
      expect(box.max.y).toBeCloseTo(0, 6);
      expect(box.min.y).toBeCloseTo(-cellSize * SLAB_THICKNESS, 6);
    });

    it("covers on the ground the outline of the cell, joint taken off", () => {
      const footprint = pathBounds(outline);

      expect(box.min.x).toBeCloseTo(footprint.x, 6);
      expect(box.max.x).toBeCloseTo(footprint.x + footprint.width, 6);
      expect(box.min.z).toBeCloseTo(footprint.y, 6);
      expect(box.max.z).toBeCloseTo(footprint.y + footprint.height, 6);
    });

    it("has no other corner than those of the outline, at the top and at the bottom", () => {
      const corners: Array<{ x: number; z: number }> = [];
      for (let index = 0; index + 1 < outline.length; index += 2) {
        corners.push({ x: outline[index]!, z: outline[index + 1]! });
      }
      const near = (a: number, b: number) => Math.abs(a - b) < cellSize * 1e-6;
      const isAt = (
        vertex: { x: number; z: number },
        corner: { x: number; z: number },
      ) => near(vertex.x, corner.x) && near(vertex.z, corner.z);

      // Tout sommet est à la verticale d'un coin du contour…
      for (const vertex of vertices) {
        expect(corners.some((corner) => isAt(vertex, corner))).toBe(true);
      }
      // … et chaque coin a un sommet en haut et un en bas de la dalle.
      for (const corner of corners) {
        const heights = vertices
          .filter((vertex) => isAt(vertex, corner))
          .map(({ y }) => y);
        expect(Math.max(...heights)).toBeCloseTo(0, 6);
        expect(Math.min(...heights)).toBeCloseTo(-cellSize * SLAB_THICKNESS, 6);
      }
    });

    it("fits inside its cell, centred on it", () => {
      const cell = pathBounds(display.outline(0, 0));

      expect(box.min.x).toBeGreaterThanOrEqual(cell.x);
      expect(box.max.x).toBeLessThanOrEqual(cell.x + cell.width);
      expect(box.min.z).toBeGreaterThanOrEqual(cell.y);
      expect(box.max.z).toBeLessThanOrEqual(cell.y + cell.height);
      expect(box.min.x + box.max.x).toBeCloseTo(0, 6);
      expect(box.min.z + box.max.z).toBeCloseTo(0, 6);
    });

    it("turns its top face up, to the light, and its bottom face down", () => {
      const flat = vertices.filter(({ normalY }) => Math.abs(normalY) > 0.5);
      const top = flat.filter(({ y }) => Math.abs(y) < cellSize * 1e-6);
      const bottom = flat.filter(({ y }) => Math.abs(y) >= cellSize * 1e-6);

      expect(top.length).toBeGreaterThan(0);
      expect(bottom.length).toBeGreaterThan(0);
      for (const { normalY } of top) expect(normalY).toBeCloseTo(1, 6);
      for (const { normalY } of bottom) expect(normalY).toBeCloseTo(-1, 6);
    });
  });
});
