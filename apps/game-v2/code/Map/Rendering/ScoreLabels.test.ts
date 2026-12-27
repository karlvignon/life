import type { InstancedBufferGeometry, Mesh, ShaderMaterial } from "three";
import { describe, expect, it } from "vitest";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import {
  SCORE_GLYPH_HEIGHT,
  SCORE_GLYPH_WIDTH,
  scoreLabelAltitude,
  scoreLabelScale,
} from "./CellShape";
import { glyphIndexOf } from "./GlyphAtlas";
import { ScoreLabels } from "./ScoreLabels";

const CELL_SIZE = 2;

interface Glyph {
  readonly x: number;
  readonly altitude: number;
  readonly z: number;
  readonly index: number;
  readonly place: number;
  readonly scale: number;
}

function setup(kind: "square" | "hex" = "square") {
  const display = createMapDisplay(kind, CELL_SIZE);
  const labels = new ScoreLabels(display);
  const mesh = labels.object as Mesh<InstancedBufferGeometry, ShaderMaterial>;
  return {
    display,
    labels,
    mesh,
    /** Les caractères dessinés, dans l'ordre où ils sont écrits. */
    glyphs(): Glyph[] {
      const anchor = mesh.geometry.getAttribute("anchor");
      const glyph = mesh.geometry.getAttribute("glyph");
      return Array.from({ length: labels.glyphCount }, (_, slot) => ({
        x: anchor.getX(slot),
        altitude: anchor.getY(slot),
        z: anchor.getZ(slot),
        index: glyph.getX(slot),
        place: glyph.getY(slot),
        scale: glyph.getZ(slot),
      }));
    },
  };
}

describe("ScoreLabels", () => {
  it("draws nothing, and stays hidden, before any score is given", () => {
    const { labels } = setup();

    expect(labels.glyphCount).toBe(0);
    expect(labels.object.visible).toBe(false);
  });

  it("draws one character per character of every score", () => {
    const { labels, glyphs } = setup();

    labels.sync({
      livingCells: [
        { x: 1, y: 1, score: 10 },
        { x: 2, y: 1, score: 8.125 },
      ],
    });

    // « 10 » puis « 8.13 ».
    expect(labels.object.visible).toBe(true);
    expect(glyphs().map(({ index }) => index)).toEqual(
      [..."108.13"].map(glyphIndexOf),
    );
  });

  it.each(["square", "hex"] as const)(
    "anchors every character of a score to its plant (%s cells)",
    (kind) => {
      const { display, labels, glyphs } = setup(kind);
      const center = display.cellCenter(2, 3);

      labels.sync({ livingCells: [{ x: 2, y: 3, score: 42 }] });

      for (const glyph of glyphs()) {
        expect(glyph.x).toBeCloseTo(center.x);
        expect(glyph.z).toBeCloseTo(center.y);
        expect(glyph.altitude).toBeCloseTo(scoreLabelAltitude(CELL_SIZE));
      }
    },
  );

  it("lays the characters side by side, centred on the plant", () => {
    const { labels, glyphs } = setup();

    labels.sync({ livingCells: [{ x: 0, y: 0, score: 123 }] });
    expect(glyphs().map(({ place }) => place)).toEqual([-1, 0, 1]);

    labels.sync({ livingCells: [{ x: 0, y: 0, score: 12 }] });
    expect(glyphs().map(({ place }) => place)).toEqual([-0.5, 0.5]);
  });

  it("shrinks a long score so that it still fits on its cell", () => {
    const { labels, glyphs } = setup();

    labels.sync({
      livingCells: [
        { x: 0, y: 0, score: 7 },
        { x: 1, y: 0, score: 123.45 },
      ],
    });

    const [short, ...long] = glyphs();
    expect(short!.scale).toBe(1);
    for (const glyph of long) {
      expect(glyph.scale).toBeCloseTo(scoreLabelScale(6));
      expect(glyph.scale).toBeLessThan(1);
      expect(6 * SCORE_GLYPH_WIDTH * glyph.scale).toBeLessThanOrEqual(1);
    }
  });

  it("sizes its characters from the size of a cell", () => {
    const { mesh } = setup();

    const { size } = mesh.material.uniforms;
    expect(size!.value.x).toBeCloseTo(SCORE_GLYPH_WIDTH * CELL_SIZE);
    expect(size!.value.y).toBeCloseTo(SCORE_GLYPH_HEIGHT * CELL_SIZE);
  });

  it("forgets the scores of the plants that are gone", () => {
    const { labels, glyphs } = setup();
    labels.sync({
      livingCells: [
        { x: 1, y: 1, score: 10 },
        { x: 2, y: 1, score: 9 },
      ],
    });

    labels.sync({ livingCells: [{ x: 1, y: 1, score: 8 }] });

    expect(glyphs().map(({ index }) => index)).toEqual([glyphIndexOf("8")]);
  });

  it("hides itself when no plant is left to score", () => {
    const { labels } = setup();
    labels.sync({ livingCells: [{ x: 1, y: 1, score: 10 }] });

    labels.sync({ livingCells: [] });

    expect(labels.glyphCount).toBe(0);
    expect(labels.object.visible).toBe(false);
  });

  it("draws nothing once cleared, and can be filled again", () => {
    const { labels } = setup();
    labels.sync({ livingCells: [{ x: 1, y: 1, score: 10 }] });

    labels.clear();
    expect(labels.glyphCount).toBe(0);
    expect(labels.object.visible).toBe(false);

    labels.sync({ livingCells: [{ x: 1, y: 1, score: 10 }] });
    expect(labels.glyphCount).toBe(2);
  });

  it("makes room for more characters than it first planned", () => {
    const { labels, glyphs } = setup();
    const livingCells = Array.from({ length: 400 }, (_, index) => ({
      x: index % 20,
      y: Math.floor(index / 20),
      score: 12.5,
    }));

    labels.sync({ livingCells });

    expect(labels.glyphCount).toBe(400 * 4);
    const last = glyphs()[400 * 4 - 1]!;
    expect(last.index).toBe(glyphIndexOf("5"));
    expect(last.place).toBe(1.5);
  });

  it("is drawn over the scene, whatever stands in front", () => {
    const { mesh } = setup();

    expect(mesh.material.depthTest).toBe(false);
    expect(mesh.material.transparent).toBe(true);
    expect(mesh.frustumCulled).toBe(false);
  });
});
