import { describe, expect, it } from "vitest";
import {
  createGlyphPixels,
  GLYPH_COUNT,
  GLYPH_HEIGHT,
  GLYPH_WIDTH,
  glyphIndexOf,
} from "./GlyphAtlas";

const CHARACTERS = "0123456789.-";

/** Le dessin d'un caractère dans l'atlas, ligne du haut d'abord. */
function drawingOf(character: string): string[] {
  const { data, width, height } = createGlyphPixels();
  const left = glyphIndexOf(character) * GLYPH_WIDTH;
  const lines: string[] = [];
  for (let y = height - 1; y >= 0; y -= 1) {
    let line = "";
    for (let x = 0; x < GLYPH_WIDTH; x += 1) {
      line += data[y * width + left + x] === 255 ? "#" : ".";
    }
    lines.push(line);
  }
  return lines;
}

describe("GlyphAtlas", () => {
  it("gives every character a score can contain its own cell", () => {
    const indices = [...CHARACTERS].map(glyphIndexOf);

    expect(new Set(indices).size).toBe(CHARACTERS.length);
    expect(GLYPH_COUNT).toBe(CHARACTERS.length);
    expect(Math.min(...indices)).toBe(0);
    expect(Math.max(...indices)).toBe(GLYPH_COUNT - 1);
  });

  it("draws a dash in place of a character it does not have", () => {
    expect(glyphIndexOf("e")).toBe(glyphIndexOf("-"));
    expect(glyphIndexOf("N")).toBe(glyphIndexOf("-"));
  });

  it("is one row of cells, a byte per point", () => {
    const { data, width, height } = createGlyphPixels();

    expect(width).toBe(GLYPH_COUNT * GLYPH_WIDTH);
    expect(height).toBe(GLYPH_HEIGHT);
    expect(data).toHaveLength(width * height);
    expect(new Set(data)).toEqual(new Set([0, 255]));
  });

  it("draws each character upright, top line first on screen", () => {
    expect(drawingOf("7")).toEqual([
      ".....",
      ".###.",
      "...#.",
      "...#.",
      "...#.",
      "...#.",
      ".....",
    ]);
    expect(drawingOf("1")).toEqual([
      ".....",
      "..#..",
      ".##..",
      "..#..",
      "..#..",
      ".###.",
      ".....",
    ]);
    expect(drawingOf(".")).toEqual([
      ".....",
      ".....",
      ".....",
      ".....",
      ".....",
      "..#..",
      ".....",
    ]);
  });

  it("keeps a margin around every character, so neighbours never touch", () => {
    for (const character of CHARACTERS) {
      const lines = drawingOf(character);
      expect(lines[0]).toBe(".....");
      expect(lines[GLYPH_HEIGHT - 1]).toBe(".....");
      for (const line of lines) {
        expect(line[0]).toBe(".");
        expect(line[GLYPH_WIDTH - 1]).toBe(".");
      }
    }
  });

  it("draws no two characters alike", () => {
    const drawings = [...CHARACTERS].map((character) =>
      drawingOf(character).join("\n"),
    );

    expect(new Set(drawings).size).toBe(CHARACTERS.length);
  });
});
