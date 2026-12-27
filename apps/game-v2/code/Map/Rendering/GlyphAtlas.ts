/**
 * Les chiffres des overlays de diagnostic : une petite police de points,
 * écrite ici pour que la scène n'ait ni fichier de police ni canevas à
 * charger. Chaque caractère tient dans une case de l'atlas, marge comprise.
 */

/** Dessin de chaque caractère, de haut en bas, sur 3 points par 5. */
const GLYPHS = {
  "0": ["###", "# #", "# #", "# #", "###"],
  "1": [" # ", "## ", " # ", " # ", "###"],
  "2": ["###", "  #", "###", "#  ", "###"],
  "3": ["###", "  #", "###", "  #", "###"],
  "4": ["# #", "# #", "###", "  #", "  #"],
  "5": ["###", "#  ", "###", "  #", "###"],
  "6": ["###", "#  ", "###", "# #", "###"],
  "7": ["###", "  #", "  #", "  #", "  #"],
  "8": ["###", "# #", "###", "# #", "###"],
  "9": ["###", "# #", "###", "  #", "###"],
  ".": ["   ", "   ", "   ", "   ", " # "],
  "-": ["   ", "   ", "###", "   ", "   "],
} as const satisfies Record<string, ReadonlyArray<string>>;

const CHARACTERS = Object.keys(GLYPHS) as ReadonlyArray<keyof typeof GLYPHS>;
const DRAWING_WIDTH = 3;
const DRAWING_HEIGHT = 5;
/** Marge d'un point autour de chaque dessin. */
const MARGIN = 1;

/** Taille, en points, de la case d'un caractère dans l'atlas. */
export const GLYPH_WIDTH = DRAWING_WIDTH + 2 * MARGIN;
export const GLYPH_HEIGHT = DRAWING_HEIGHT + 2 * MARGIN;
export const GLYPH_COUNT = CHARACTERS.length;

/** Caractère dessiné à la place de ceux que la police n'a pas. */
const UNKNOWN_CHARACTER = "-";

/** Rang de la case de ce caractère dans l'atlas. */
export function glyphIndexOf(character: string): number {
  const index = CHARACTERS.indexOf(character as keyof typeof GLYPHS);
  return index >= 0 ? index : CHARACTERS.indexOf(UNKNOWN_CHARACTER);
}

export interface GlyphPixels {
  /** Un octet par point, ligne du bas d'abord : 255 pour l'encre, 0 sinon. */
  readonly data: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/** L'atlas : les caractères côte à côte, dans l'ordre de `glyphIndexOf`. */
export function createGlyphPixels(): GlyphPixels {
  const width = GLYPH_COUNT * GLYPH_WIDTH;
  const data = new Uint8Array(width * GLYPH_HEIGHT);
  CHARACTERS.forEach((character, glyph) => {
    GLYPHS[character].forEach((line, row) => {
      // Une texture se lit du bas vers le haut : la première ligne du
      // dessin est la plus haute.
      const y = GLYPH_HEIGHT - 1 - MARGIN - row;
      for (let column = 0; column < DRAWING_WIDTH; column += 1) {
        if (line[column] !== "#") continue;
        data[y * width + glyph * GLYPH_WIDTH + MARGIN + column] = 255;
      }
    });
  });
  return { data, width, height: GLYPH_HEIGHT };
}
