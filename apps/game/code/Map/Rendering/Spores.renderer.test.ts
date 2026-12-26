import { describe, expect, it } from "vitest";
import { SporesRenderer } from "./Spores.renderer";

const CELL_SIZE = 16;

describe("SporesRenderer", () => {
  it("draws each spore centred on its tile, inside the tile", () => {
    const view = new SporesRenderer(CELL_SIZE);

    view.sync({ spores: [{ x: 2, y: 3, color: 0xff0000 }] });

    const bounds = view.getLocalBounds();
    expect(bounds.x + bounds.width / 2).toBeCloseTo(2.5 * CELL_SIZE);
    expect(bounds.y + bounds.height / 2).toBeCloseTo(3.5 * CELL_SIZE);
    expect(bounds.width).toBeGreaterThan(0);
    expect(bounds.width).toBeLessThan(CELL_SIZE);
    expect(bounds.height).toBeLessThan(CELL_SIZE);

    view.destroy();
  });

  it("spans every spore it is given, and nothing once they are gone", () => {
    const view = new SporesRenderer(CELL_SIZE);

    view.sync({
      spores: [
        { x: 0, y: 0, color: 0xff0000 },
        { x: 4, y: 1, color: 0x0000ff },
      ],
    });
    const bounds = view.getLocalBounds();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeGreaterThan(4 * CELL_SIZE);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(5 * CELL_SIZE);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(2 * CELL_SIZE);

    view.sync({ spores: [] });
    expect(view.getLocalBounds().width).toBe(0);

    view.destroy();
  });

  it("never catches the pointer: a click goes to the tile under it", () => {
    expect(new SporesRenderer(CELL_SIZE).eventMode).toBe("none");
  });
});
