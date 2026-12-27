import { describe, expect, it } from "vitest";
import { createMapDisplay } from "./createMapDisplay";
import { normalize, pathBounds, splitAtHeight } from "./MapDisplay";

describe("splitAtHeight", () => {
  const square = [0, 0, 10, 0, 10, 10, 0, 10];
  // Hexagone pointe en haut, de (5, 0) à (5, 12).
  const hexagon = [5, 0, 10, 3, 10, 9, 5, 12, 0, 9, 0, 3];
  const areaOf = (path: number[]) => {
    let twice = 0;
    for (let index = 0; index < path.length; index += 2) {
      const next = (index + 2) % path.length;
      twice += path[index]! * path[next + 1]! - path[next]! * path[index + 1]!;
    }
    return Math.abs(twice) / 2;
  };

  it("cuts a square into the rectangle above and the rectangle below", () => {
    const { above, below } = splitAtHeight(square, 4);
    expect(above).toEqual([0, 0, 10, 0, 10, 4, 0, 4]);
    expect(pathBounds(below)).toEqual({ x: 0, y: 4, width: 10, height: 6 });
    expect(areaOf(below)).toBe(60);
  });

  it("keeps the whole shape on one side when the cut misses it", () => {
    expect(splitAtHeight(square, 0)).toEqual({ above: [], below: square });
    expect(splitAtHeight(square, -3)).toEqual({ above: [], below: square });
    expect(splitAtHeight(square, 10)).toEqual({ above: square, below: [] });
    expect(splitAtHeight(square, 25)).toEqual({ above: square, below: [] });
  });

  it("cuts a hexagon through its slanted sides and through its corners", () => {
    for (const y of [1.5, 3, 6, 9, 10.5]) {
      const { above, below } = splitAtHeight(hexagon, y);
      expect(pathBounds(above).y + pathBounds(above).height).toBeCloseTo(y, 9);
      expect(pathBounds(below).y).toBeCloseTo(y, 9);
      expect(areaOf(above) + areaOf(below)).toBeCloseTo(areaOf(hexagon), 9);
    }
    // Au milieu d'une pente : la coupe est deux fois moins large que la case.
    expect(pathBounds(splitAtHeight(hexagon, 1.5).above)).toEqual({
      x: 2.5,
      y: 0,
      width: 5,
      height: 1.5,
    });
  });

  it("does not change the shape it is given", () => {
    const copy = [...hexagon];
    splitAtHeight(hexagon, 6).above.push(99);
    splitAtHeight(hexagon, 20).above.push(99);
    expect(hexagon).toEqual(copy);
  });
});

describe("pathBounds", () => {
  it("frames every point of every path", () => {
    expect(pathBounds([1, 2, 5, -3], [0, 4])).toEqual({
      x: 0,
      y: -3,
      width: 5,
      height: 7,
    });
  });

  it("is empty for no point", () => {
    expect(pathBounds()).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    expect(pathBounds([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
});

describe("normalize", () => {
  it("keeps the direction and gives it a length of one", () => {
    expect(normalize({ x: 3, y: -4 })).toEqual({ x: 0.6, y: -0.8 });
    expect(normalize({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });
});

describe("createMapDisplay", () => {
  it("refuses a cell size that cannot be drawn", () => {
    for (const size of [0, -4, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => createMapDisplay("square", size)).toThrow(RangeError);
      expect(() => createMapDisplay("hex", size)).toThrow(RangeError);
    }
  });
});
