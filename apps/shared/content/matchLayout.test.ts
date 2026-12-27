import { describe, expect, it } from "vitest";
import type { CellOffset, GridBounds, MapGrid } from "./map/grid";
import { hexGrid } from "./map/hexGrid";
import { squareGrid } from "./map/squareGrid";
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

const keyOf = ({ x, y }: CellOffset) => `${x},${y}`;

interface GridCase {
  readonly name: string;
  readonly create: (bounds: GridBounds) => MapGrid;
  /**
   * Écart attendu entre deux cases, recalculé ici sans `MapGrid.distance` :
   * le test ne se vérifie pas avec la fonction qu'il éprouve.
   */
  readonly gap: (left: CellOffset, right: CellOffset) => number;
}

const GRID_CASES: ReadonlyArray<GridCase> = [
  {
    name: "square",
    create: squareGrid,
    gap: (left, right) =>
      Math.max(Math.abs(left.x - right.x), Math.abs(left.y - right.y)),
  },
  {
    name: "hex",
    create: hexGrid,
    // En demi-cases : chaque ligne franchie en rattrape une sur le côté.
    gap: (left, right) => {
      const halfColumn = ({ x, y }: CellOffset) => 2 * x + (y % 2);
      const rows = Math.abs(left.y - right.y);
      const halves = Math.abs(halfColumn(left) - halfColumn(right));
      return rows + Math.max(0, (halves - rows) / 2);
    },
  },
];

describe.each(GRID_CASES)("on a $name grid", ({ create, gap }) => {
  const GRID = create({ width: 40, height: 30 });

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
      for (let seed = 0; seed < 50; seed += 1) {
        const cells = scatterPlacement({ margin: 1, spacing })({
          count: 6,
          grid: GRID,
          taken,
          random: seeded(seed),
        });

        const all = [...taken, ...cells];
        for (const [index, cell] of all.entries()) {
          for (const other of all.slice(index + 1)) {
            expect(gap(cell, other)).toBeGreaterThanOrEqual(spacing);
          }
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
      const grid = create({ width: 6, height: 6 });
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
      const grid = create({ width: 4, height: 4 });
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
          grid: create({ width: 2, height: 2 }),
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

    it("places the pickups last, clear of every fixture, with a seed", () => {
      const counts = { stepOn: 2, surround: 3 };
      const plan = (seed: number) =>
        planMatchLayout(
          { ...setup(3), pickups: { counts, place } },
          { grid: GRID, playerIds: players, random: seeded(seed) },
        );

      const { pickups, spawns, sacredTrees } = plan(21);

      expect(pickups!.sites.map(({ kind }) => kind).sort()).toEqual(
        Object.entries(counts).flatMap(([kind, count]) =>
          Array.from({ length: count }, () => kind),
        ),
      );
      const taken = [...spawns, ...sacredTrees, ...pickups!.sites].map(keyOf);
      expect(new Set(taken).size).toBe(taken.length);
      expect(Number.isSafeInteger(pickups!.seed)).toBe(true);
      expect(plan(22).pickups!.seed).not.toBe(pickups!.seed);
      // Une disposition qui n'en demande pas n'en a pas.
      expect(
        planMatchLayout(setup(3), {
          grid: GRID,
          playerIds: players,
          random: seeded(21),
        }).pickups,
      ).toBeUndefined();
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
});

describe("scatterPlacement, where the two grids disagree", () => {
  /** Un aléa qui tire ces cases, dans cet ordre, sur une carte de 10 × 10. */
  function drawing(...cells: CellOffset[]): () => number {
    const values = cells.flatMap(({ x, y }) => [x, y]);
    let next = 0;
    return () => (values[next++]! + 0.5) / 10;
  }

  const taken = { x: 3, y: 2 };
  // En diagonale de `taken` : voisine en carré, à deux pas en hexagonal.
  const diagonal = { x: 4, y: 3 };
  const far = { x: 8, y: 8 };
  const choose = (grid: MapGrid) =>
    scatterPlacement({ margin: 0, spacing: 2 })({
      count: 1,
      grid,
      taken: [taken],
      random: drawing(diagonal, far),
    });

  it("refuses a diagonal cell as too close on a square grid", () => {
    expect(choose(squareGrid({ width: 10, height: 10 }))).toEqual([far]);
  });

  it("takes the same cell on a hex grid, where it is two steps away", () => {
    expect(choose(hexGrid({ width: 10, height: 10 }))).toEqual([diagonal]);
  });
});

describe("fixedPlacement", () => {
  const cells = [
    { x: 3, y: 1 },
    { x: 7, y: 1 },
    { x: 5, y: 9 },
  ];
  const request = {
    grid: squareGrid({ width: 40, height: 30 }),
    taken: [],
    random: seeded(1),
  };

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
