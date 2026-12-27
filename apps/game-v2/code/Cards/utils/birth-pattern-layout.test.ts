import { describe, expect, it } from "vitest";
import {
  BIRTH_SHAPE_IDS,
  layoutBirthShape,
} from "@/shared/content/birthShapes";
import { GRID_KINDS } from "@/shared/content/map/mapGrid";
import { layoutBirthPattern } from "./birth-pattern-layout";

const pointsOf = (polygon: string) =>
  polygon.split(" ").map((point) => point.split(",").map(Number));

describe.each(GRID_KINDS)("layoutBirthPattern (%s)", (kind) => {
  it.each(BIRTH_SHAPE_IDS)(
    "draws the parents of a %s around the birth",
    (id) => {
      const shape = layoutBirthShape(id, kind);

      const { viewBox, parents, birth } = layoutBirthPattern(shape, kind);

      expect(parents).toHaveLength(shape.parents.length);
      expect(new Set([...parents, birth]).size).toBe(parents.length + 1);
      expect(pointsOf(birth)).toHaveLength(kind === "square" ? 4 : 6);
      for (const [x, y] of [...parents, birth].flatMap(pointsOf)) {
        expect(x).toBeGreaterThanOrEqual(viewBox.x);
        expect(x).toBeLessThanOrEqual(viewBox.x + viewBox.width);
        expect(y).toBeGreaterThanOrEqual(viewBox.y);
        expect(y).toBeLessThanOrEqual(viewBox.y + viewBox.height);
      }
    },
  );
});
