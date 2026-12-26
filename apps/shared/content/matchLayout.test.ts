import { describe, expect, it } from "vitest";
import type { CellOffset, GridBounds } from "./grid";
import {
  fixedPlacement,
  planMatchLayout,
  scatterPlacement,
  type FixturePlacement,
  type FixtureSetup,
} from "./matchLayout";

/** Un aléa qui se répète : la même graine donne la même suite. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

const GRID: GridBounds = { width: 40, height: 30 };
const keyOf = ({ x, y }: CellOffset) => `${x},${y}`;
const gap = (left: CellOffset, right: CellOffset) =>
  Math.max(Math.abs(left.x - right.x), Math.abs(left.y - right.y));

describe("scatterPlacement", () => {
  it("chooses as many distinct cells as asked, away from the edges", () => {
    const margin = 3;
    const cells = scatterPlacement({ margin, spacing: 4 })({
      count: 12,
      grid: GRID,
      taken: [],
      random: seeded(1),
    });

    expect(cells).toHaveLength(12);
    expect(new Set(cells.map(keyOf)).size).toBe(12);
    for (const { x, y } of cells) {
      expect(x).toBeGreaterThanOrEqual(margin);
      expect(x).toBeLessThan(GRID.width - margin);
      expect(y).toBeGreaterThanOrEqual(margin);
      expect(y).toBeLessThan(GRID.height - margin);
    }
  });

  it("keeps its cells apart from each other and from the cells already taken", () => {
    const spacing = 5;
    const taken = [
      { x: 10, y: 10 },
      { x: 30, y: 20 },
    ];
    const cells = scatterPlacement({ margin: 1, spacing })({
      count: 6,
      grid: GRID,
      taken,
      random: seeded(2),
    });

    const all = [...taken, ...cells];
    for (const [index, cell] of all.entries()) {
      for (const other of all.slice(index + 1)) {
        expect(gap(cell, other)).toBeGreaterThanOrEqual(spacing);
      }
    }
  });

  it("gives the same cells for the same randomness, and others for another", () => {
    const place = scatterPlacement({ margin: 2, spacing: 3 });
    const request = { count: 5, grid: GRID, taken: [] };

    const first = place({ ...request, random: seeded(7) });

    expect(place({ ...request, random: seeded(7) })).toEqual(first);
    expect(place({ ...request, random: seeded(8) })).not.toEqual(first);
  });

  it("brings its cells closer when the grid is too small to keep them apart", () => {
    const grid = { width: 6, height: 6 };
    const cells = scatterPlacement({ margin: 1, spacing: 9 })({
      count: 10,
      grid,
      taken: [],
      random: seeded(3),
    });

    expect(new Set(cells.map(keyOf)).size).toBe(10);
    for (const { x, y } of cells) {
      expect(x).toBeGreaterThanOrEqual(1);
      expect(x).toBeLessThan(grid.width - 1);
      expect(y).toBeGreaterThanOrEqual(1);
      expect(y).toBeLessThan(grid.height - 1);
    }
  });

  it("uses the margin only once nothing else is free", () => {
    const grid = { width: 4, height: 4 };
    const inner = 4;
    const cells = scatterPlacement({ margin: 1, spacing: 1 })({
      count: inner + 2,
      grid,
      taken: [],
      random: seeded(4),
    });

    expect(new Set(cells.map(keyOf)).size).toBe(inner + 2);
    const inside = cells.filter(
      ({ x, y }) => x >= 1 && x <= 2 && y >= 1 && y <= 2,
    );
    expect(inside).toHaveLength(inner);
  });

  it("refuses to choose more cells than the grid has", () => {
    const place = scatterPlacement({ margin: 0, spacing: 1 });

    expect(() =>
      place({
        count: 5,
        grid: { width: 2, height: 2 },
        taken: [],
        random: seeded(5),
      }),
    ).toThrow(RangeError);
    expect(
      place({ count: 0, grid: GRID, taken: [], random: seeded(5) }),
    ).toEqual([]);
  });

  it.each([-1, 1.5, Number.NaN])(
    "refuses a margin or a spacing of %s",
    (value) => {
      expect(() => scatterPlacement({ margin: value, spacing: 1 })).toThrow(
        RangeError,
      );
      expect(() => scatterPlacement({ margin: 1, spacing: value })).toThrow(
        RangeError,
      );
    },
  );
});

describe("fixedPlacement", () => {
  const cells = [
    { x: 3, y: 1 },
    { x: 7, y: 1 },
    { x: 5, y: 9 },
  ];
  const request = { grid: GRID, taken: [], random: seeded(1) };

  it("gives its cells in their order, whatever the randomness", () => {
    const place = fixedPlacement(cells);

    expect(place({ ...request, count: 3 })).toEqual(cells);
    expect(place({ ...request, count: 2, random: seeded(2) })).toEqual(
      cells.slice(0, 2),
    );
    expect(place({ ...request, count: 0 })).toEqual([]);
  });

  it("hands out copies: its own cells cannot be changed", () => {
    const place = fixedPlacement(cells);

    (place({ ...request, count: 1 })[0] as { x: number }).x = 99;

    expect(place({ ...request, count: 1 })).toEqual([cells[0]]);
  });

  it("refuses to give more cells than it has", () => {
    expect(() => fixedPlacement(cells)({ ...request, count: 4 })).toThrow(
      "a fixed placement has 3 cells, 4 asked",
    );
  });
});

describe("planMatchLayout", () => {
  const place = scatterPlacement({ margin: 2, spacing: 4 });
  const setup = (count: number): FixtureSetup => ({
    spawns: { place },
    sacredTrees: { count, place },
  });
  const players = ["ada", "bob", "cy"];

  it("gives one spawn to each player, in their order, and the sacred trees", () => {
    const layout = planMatchLayout(setup(3), {
      grid: GRID,
      playerIds: players,
      random: seeded(11),
    });

    expect(layout.spawns.map(({ playerId }) => playerId)).toEqual(players);
    expect(layout.sacredTrees).toHaveLength(3);
    const cells = [...layout.spawns, ...layout.sacredTrees].map(keyOf);
    expect(new Set(cells).size).toBe(players.length + 3);
  });

  it("tells the sacred trees where the spawns already are", () => {
    const seen: CellOffset[][] = [];
    const spy: FixturePlacement = (request) => {
      seen.push([...request.taken]);
      return place(request);
    };

    const layout = planMatchLayout(
      { spawns: { place: spy }, sacredTrees: { count: 2, place: spy } },
      { grid: GRID, playerIds: players, random: seeded(12) },
    );

    expect(seen[0]).toEqual([]);
    expect(seen[1]).toEqual(layout.spawns.map(({ x, y }) => ({ x, y })));
  });

  it("is the same for the same randomness", () => {
    const request = { grid: GRID, playerIds: players };

    expect(
      planMatchLayout(setup(3), { ...request, random: seeded(13) }),
    ).toEqual(planMatchLayout(setup(3), { ...request, random: seeded(13) }));
  });

  it("refuses what an injected placement gets wrong", () => {
    const request = {
      grid: GRID,
      playerIds: ["ada", "bob"],
      random: seeded(14),
    };
    const fixed =
      (...cells: CellOffset[]): FixturePlacement =>
      () =>
        cells;
    const withSpawns = (spawns: FixturePlacement): FixtureSetup => ({
      spawns: { place: spawns },
      sacredTrees: { count: 0, place },
    });

    // Pas assez de cases, une case hors de la grille, la même case deux fois.
    expect(() =>
      planMatchLayout(withSpawns(fixed({ x: 1, y: 1 })), request),
    ).toThrow(/2 expected/);
    expect(() =>
      planMatchLayout(
        withSpawns(fixed({ x: 1, y: 1 }, { x: GRID.width, y: 1 })),
        request,
      ),
    ).toThrow(/outside the grid/);
    expect(() =>
      planMatchLayout(
        withSpawns(fixed({ x: 1, y: 1 }, { x: 1, y: 1 })),
        request,
      ),
    ).toThrow(/already taken/);
    // Un sacred-tree sur un spawn.
    expect(() =>
      planMatchLayout(
        {
          spawns: { place: fixed({ x: 1, y: 1 }, { x: 5, y: 5 }) },
          sacredTrees: { count: 1, place: fixed({ x: 5, y: 5 }) },
        },
        request,
      ),
    ).toThrow(/already taken/);
  });
});
