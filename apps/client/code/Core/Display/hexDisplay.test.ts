import { describe, expect, it } from "vitest";
import { createMapDisplay } from "./createMapDisplay";
import { hexDisplay } from "./hexDisplay";
import { pathBounds } from "./MapDisplay";
import { describeMapDisplayContract } from "./Testing/mapDisplayContract";

describeMapDisplayContract("affichage hexagonal", hexDisplay);

describe("affichage hexagonal", () => {
  const SIZE = 16;
  const RADIUS = SIZE / Math.sqrt(3);
  const display = hexDisplay(SIZE);

  it("is the display of a map of hexagonal cells", () => {
    expect(createMapDisplay("hex", SIZE).kind).toBe("hex");
  });

  it("draws a cell point up, as wide as the cell size and a little taller", () => {
    const outline = display.outline(0, 0);
    expect(outline).toHaveLength(12);
    // Première pointe en haut, puis dans le sens horaire.
    expect(outline[0]).toBeCloseTo(0, 9);
    expect(outline[1]).toBeCloseTo(-RADIUS, 9);
    expect(outline[2]).toBeCloseTo(SIZE / 2, 9);
    expect(outline[3]).toBeCloseTo(-RADIUS / 2, 9);
    const bounds = pathBounds(outline);
    expect(bounds.width).toBeCloseTo(SIZE, 9);
    expect(bounds.height).toBeCloseTo(RADIUS * 2, 9);
    // Six côtés de même longueur : celle du rayon.
    for (let index = 0; index < 6; index++) {
      const next = (index + 1) % 6;
      expect(
        Math.hypot(
          outline[next * 2]! - outline[index * 2]!,
          outline[next * 2 + 1]! - outline[index * 2 + 1]!,
        ),
      ).toBeCloseTo(RADIUS, 9);
    }
  });

  it("shifts odd rows half a cell to the right, and packs the rows", () => {
    expect(display.pitch.x).toBe(SIZE);
    expect(display.pitch.y).toBeCloseTo(RADIUS * 1.5, 9);
    const even = display.cellCenter(2, 2);
    const odd = display.cellCenter(2, 3);
    expect(even.x).toBeCloseTo(2.5 * SIZE, 9);
    expect(odd.x).toBeCloseTo(3 * SIZE, 9);
    expect(odd.y - even.y).toBeCloseTo(RADIUS * 1.5, 9);
    expect(display.cellCenter(0, 0).y).toBeCloseTo(RADIUS, 9);
  });

  it("reads an offset in axial coordinates: east, then south-east", () => {
    const east = display.offsetVector({ x: 1, y: 0 });
    const southEast = display.offsetVector({ x: 0, y: 1 });
    expect(east.x).toBeCloseTo(SIZE, 9);
    expect(east.y).toBeCloseTo(0, 9);
    expect(southEast.x).toBeCloseTo(SIZE / 2, 9);
    expect(southEast.y).toBeCloseTo(RADIUS * 1.5, 9);
  });

  it("gives the gap between two rows to the nearest cell", () => {
    // Juste sous la pointe haute de (1, 1) : encore dans (1, 1) ; juste
    // au-dessus : dans l'une des deux cases de la ligne du dessus.
    const tip = display.cellCenter(1, 1);
    expect(display.cellAt(tip.x, tip.y - RADIUS + 0.01)).toEqual({
      x: 1,
      y: 1,
    });
    expect(display.cellAt(tip.x - 0.01, tip.y - RADIUS - 0.01)).toEqual({
      x: 1,
      y: 0,
    });
    expect(display.cellAt(tip.x + 0.01, tip.y - RADIUS - 0.01)).toEqual({
      x: 2,
      y: 0,
    });
  });

  it("makes the map half a cell wider than its columns, for the shifted rows", () => {
    const size = display.mapSize({ width: 4, height: 3 });
    expect(size.width).toBeCloseTo(4.5 * SIZE, 9);
    expect(size.height).toBeCloseTo(RADIUS * (1.5 * 2 + 2), 9);
    // Une seule ligne : rien n'est décalé.
    expect(display.mapSize({ width: 4, height: 1 }).width).toBeCloseTo(
      4 * SIZE,
      9,
    );
  });

  it("points to the upper right when a cell is not turned, then turns by sixths", () => {
    const degrees = [0, 60, 120, 180, 240, 300].map((rotation) => {
      const { x, y } = display.forwardVector(rotation);
      return Math.round((Math.atan2(y, x) * 180) / Math.PI);
    });
    // Angles à l'écran, `y` vers le bas : -60° est en haut à droite.
    expect(degrees).toEqual([-60, 0, 60, 120, 180, -120]);
  });
});
