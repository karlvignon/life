import { describe, expect, it } from "vitest";
import { cardPattern } from "@/shared/cards/CardPattern";
import { createEssenceCatalog } from "../../../Plants/main";
import { GridPattern } from "./GridPattern.component";

const essences = createEssenceCatalog();
const essenceOf = (essenceId: string | undefined) =>
  essences.get(essenceId ?? "mushroom");

describe("GridPattern", () => {
  it("keeps the declared grid and gives each cell its essence", () => {
    const pattern = new GridPattern(
      {
        width: 3,
        height: 3,
        cells: [
          { x: 1, y: 1 },
          { x: 1, y: 2, essenceId: "mushroom-sprout" },
        ],
      },
      essenceOf,
    );

    expect(
      pattern.getCells().map(({ x, y, essence }) => [x, y, essence.id]),
    ).toEqual([
      [1, 1, "mushroom"],
      [1, 2, "mushroom-sprout"],
    ]);
    // Les bords vides déclarés sont conservés.
    expect(pattern.getBounds()).toEqual({ width: 3, height: 3 });
  });

  it("gives each cell its own behaviors, and none by default", () => {
    const power = {
      type: "lifecycle-effects",
      id: "power",
      inheritableScore: 2,
    } as const;
    const pattern = new GridPattern(
      {
        width: 2,
        height: 1,
        cells: [
          { x: 0, y: 0 },
          { x: 1, y: 0, behaviors: [power] },
        ],
      },
      essenceOf,
    );

    expect(pattern.getCells().map(({ behaviors }) => behaviors)).toEqual([
      [],
      [{ behaviorId: "power", inheritanceRemaining: 2 }],
    ]);
    expect(
      () =>
        new GridPattern(
          {
            width: 1,
            height: 1,
            cells: [{ x: 0, y: 0, behaviors: [power, power] }],
          },
          essenceOf,
        ),
    ).toThrow("pattern cell (0,0) declares the same behavior twice");
  });

  it.each([
    ["an empty pattern", { width: 2, height: 2, cells: [] }, "at least one"],
    [
      "a cell outside the grid",
      { width: 2, height: 2, cells: [{ x: 2, y: 0 }] },
      "outside its 2x2 grid",
    ],
    [
      "a negative cell",
      { width: 2, height: 2, cells: [{ x: 0, y: -1 }] },
      "outside its 2x2 grid",
    ],
    [
      "a cell declared twice",
      {
        width: 2,
        height: 2,
        cells: [
          { x: 1, y: 1 },
          { x: 1, y: 1 },
        ],
      },
      "declared twice",
    ],
    [
      "a grid without size",
      { width: 0, height: 2, cells: [{ x: 0, y: 0 }] },
      "pattern size",
    ],
  ])("rejects %s", (_label, definition, message) => {
    expect(() => new GridPattern(definition, essenceOf)).toThrow(message);
  });
});

describe("cardPattern", () => {
  it("reads cells row by row and preserves declared dead borders", () => {
    expect(cardPattern("x=3;y=3;cells=000010010")).toEqual({
      width: 3,
      height: 3,
      cells: [
        { x: 1, y: 1 },
        { x: 1, y: 2 },
      ],
    });
  });

  it("assigns the given essence to every cell", () => {
    expect(cardPattern("x=2;y=1;cells=11", "mushroom-sprout").cells).toEqual([
      { x: 0, y: 0, essenceId: "mushroom-sprout" },
      { x: 1, y: 0, essenceId: "mushroom-sprout" },
    ]);
  });

  it.each([
    "3x3:000010010",
    "x=3;y=3;000010010",
    "x=3; y=3;cells=000010010",
    "x=-3;y=3;cells=000010010",
    "x=3.5;y=3;cells=000010010",
  ])("rejects the malformed structure %s", (encoding) => {
    expect(() => cardPattern(encoding)).toThrow(SyntaxError);
  });

  it.each([
    "x=0;y=2;cells=1",
    "x=2;y=0;cells=1",
    "x=9007199254740992;y=1;cells=1",
  ])("rejects invalid dimensions in %s", (encoding) => {
    expect(() => cardPattern(encoding)).toThrow(RangeError);
  });

  it.each(["x=2;y=2;cells=10a1", "x=2;y=2;cells=10 1"])(
    "rejects non-binary cells in %s",
    (encoding) => {
      expect(() => cardPattern(encoding)).toThrow(SyntaxError);
    },
  );

  it.each(["x=2;y=2;cells=101", "x=2;y=2;cells=10101"])(
    "rejects the wrong number of cells in %s",
    (encoding) => {
      expect(() => cardPattern(encoding)).toThrow("exactly 4 bits");
    },
  );

  it("rejects a pattern without a living cell", () => {
    expect(() => cardPattern("x=2;y=2;cells=0000")).toThrow(
      "at least one living cell",
    );
  });

  it("returns immutable data", () => {
    const definition = cardPattern("x=1;y=1;cells=1");

    expect(Object.isFrozen(definition)).toBe(true);
    expect(Object.isFrozen(definition.cells)).toBe(true);
    expect(Object.isFrozen(definition.cells[0])).toBe(true);
  });
});
