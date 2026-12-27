import { describe, expect, it } from "vitest";
import { TILE_FLASH_DURATION_MS, TileFlashes } from "./TileFlashes";

describe("TileFlashes", () => {
  it("has nothing to show before any tile is flashed", () => {
    const flashes = new TileFlashes();

    expect(flashes.size).toBe(0);
    expect(flashes.advance(16)).toEqual([]);
  });

  it("starts a flashed tile at full brightness", () => {
    const flashes = new TileFlashes();

    flashes.flash([4, 9]);

    expect(flashes.advance(0)).toEqual([
      { index: 4, opacity: 1 },
      { index: 9, opacity: 1 },
    ]);
  });

  it("fades a tile in proportion to the time that passed", () => {
    const flashes = new TileFlashes(200);
    flashes.flash([3]);

    expect(flashes.advance(50)).toEqual([{ index: 3, opacity: 0.75 }]);
    expect(flashes.advance(100)).toEqual([{ index: 3, opacity: 0.25 }]);
  });

  it("names a tile one last time, dark, when its flash ends", () => {
    const flashes = new TileFlashes(200);
    flashes.flash([3]);

    expect(flashes.advance(200)).toEqual([{ index: 3, opacity: 0 }]);
    expect(flashes.size).toBe(0);
    expect(flashes.advance(16)).toEqual([]);
  });

  it("restarts the flash of a tile rewritten again", () => {
    const flashes = new TileFlashes(200);
    flashes.flash([3]);
    flashes.advance(150);

    flashes.flash([3]);

    expect(flashes.advance(0)).toEqual([{ index: 3, opacity: 1 }]);
    expect(flashes.size).toBe(1);
  });

  it("fades each tile from the moment it was flashed", () => {
    const flashes = new TileFlashes(200);
    flashes.flash([1]);
    flashes.advance(100);
    flashes.flash([2]);

    expect(flashes.advance(100)).toEqual([
      { index: 1, opacity: 0 },
      { index: 2, opacity: 0.5 },
    ]);
  });

  it("does not let a broken frame time move the flashes", () => {
    const flashes = new TileFlashes(200);
    flashes.flash([3]);

    for (const elapsed of [Number.NaN, -50, Number.POSITIVE_INFINITY]) {
      expect(flashes.advance(elapsed)).toEqual([{ index: 3, opacity: 1 }]);
    }
  });

  it("gives back the tiles still flashing when cleared", () => {
    const flashes = new TileFlashes();
    flashes.flash([7, 2]);

    expect(flashes.clear()).toEqual([7, 2]);
    expect(flashes.size).toBe(0);
    expect(flashes.clear()).toEqual([]);
  });

  it("lasts a fraction of a second by default", () => {
    const flashes = new TileFlashes();
    flashes.flash([0]);

    expect(flashes.advance(TILE_FLASH_DURATION_MS / 2)).toEqual([
      { index: 0, opacity: 0.5 },
    ]);
  });
});
