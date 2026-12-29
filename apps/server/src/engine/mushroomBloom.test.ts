import { describe, expect, it } from "vitest";
import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import { VITALITY_POWER } from "@/shared/content/cards/CardPower";
import { MUSHROOM_BLOOM_BIRTH_BEHAVIOR_ID } from "@/shared/content/catalogs/builtinBehaviors";
import { MUSHROOM_BLOOM_ESSENCE_ID } from "@/shared/content/essences";
import type { CellOffset } from "@/shared/content/map/grid";
import { GRID_KINDS } from "@/shared/content/map/mapGrid";
import { RED_TEAM_ID } from "@/shared/content/roster";
import { currentAttribute } from "./attributes/current";
import { cellAt, gridOf, type CellSeed } from "./board/board";
import { matchContent } from "./content";
import type { GameEngine } from "./engine";
import {
  createTestEngine,
  livingPositions,
  RED_PLAYER,
  spawnCells,
  stepOnce,
} from "./Testing/fixtures";

/**
 * La floraison des Blooms, jouée pour de vrai sur chaque type de grille. Le
 * nombre de parents et les cases des rejetons sont lus dans la règle.
 */

const SIZE = 15;
const CENTER = { x: 7, y: 7 };
/** De quoi fleurir plusieurs fois, quel que soit le réglage du contenu. */
const POINTS = 3;
const BLOOM = {
  essenceId: MUSHROOM_BLOOM_ESSENCE_ID,
  reproductionPoints: POINTS,
};
const RED = { playerId: RED_PLAYER, teamId: RED_TEAM_ID };
const GROWTH = 3;

describe.each(GRID_KINDS)("a mushroom bloom on %s cells", (gridKind) => {
  const start = (growth = 0) =>
    createTestEngine({
      size: SIZE,
      map: { gridKind },
      gameData: { growthCycles: { mushroom: growth } },
    });
  const rule = matchContent(start().state).behaviors.get(
    MUSHROOM_BLOOM_BIRTH_BEHAVIOR_ID,
  );
  if (rule.kind !== "evolution.bloom") throw new Error("kind");
  const { minimumParents, offsets } = rule;

  const around = (engine: GameEngine, from: CellOffset = CENTER) => {
    const grid = gridOf(engine.state.board);
    return grid.neighborOffsets.map((offset) => grid.translate(from, offset));
  };
  /**
   * Voisines du milieu, autant que de parents, qui n'entourent assez aucune
   * autre case : alignés, trois Blooms fleuriraient des deux côtés.
   */
  const spots = (engine: GameEngine): CellOffset[] => {
    const grid = gridOf(engine.state.board);
    const tiles = Array.from({ length: SIZE * SIZE }, (_, index) =>
      grid.positionOf(index),
    );
    const pick = (from: CellOffset[], count: number): CellOffset[][] =>
      count === 0
        ? [[]]
        : from.flatMap((spot, rank) =>
            pick(from.slice(rank + 1), count - 1).map((rest) => [
              spot,
              ...rest,
            ]),
          );
    return pick(around(engine), minimumParents).find((chosen) =>
      tiles.every(
        ({ x, y }) =>
          (x === CENTER.x && y === CENTER.y) ||
          chosen.filter((spot) => grid.distance(spot, { x, y }) === 1).length <
            minimumParents,
      ),
    )!;
  };
  /** Pose `count` Blooms autour de la case du milieu. */
  const ring = (
    engine: GameEngine,
    count: number,
    cell: Partial<CellSeed> = {},
  ) =>
    spawnCells(
      engine,
      spots(engine)
        .slice(0, count)
        .map((spot) => ({ ...BLOOM, ...spot, ...cell })),
    );
  const born = (engine: GameEngine) =>
    [...engine.state.board.cells.values()].filter(
      ({ origin }) => origin === "evolution",
    );
  const points = (engine: GameEngine, { x, y }: CellOffset) =>
    currentAttribute(
      engine.state,
      cellAt(engine.state.board, x, y)!,
      "reproductionPoints",
    );

  it("fills the middle, and gives each parent an offshoot, in one cycle", () => {
    const engine = start();
    const parents = ring(engine, minimumParents);

    stepOnce(engine);

    const middle = cellAt(engine.state.board, CENTER.x, CENTER.y)!;
    expect(middle).toMatchObject({
      essenceId: MUSHROOM_BLOOM_ESSENCE_ID,
      playerId: parents[0]!.playerId,
    });
    expect(born(engine)).toHaveLength(1 + minimumParents);
    // Chaque parent a payé une fois, pour les deux ; ses petits en partent.
    for (const cell of engine.state.board.cells.values()) {
      expect(points(engine, cell)).toBe(POINTS - 1);
    }
    const grid = gridOf(engine.state.board);
    for (const child of born(engine).filter((cell) => cell !== middle)) {
      expect(
        parents.some((parent) =>
          offsets.some((offset) => {
            const { x, y } = grid.translate(parent, offset);
            return x === child.x && y === child.y;
          }),
        ),
      ).toBe(true);
    }
  });

  it.runIf(gridKind === "square")("happens on both sides of a line", () => {
    const engine = start();
    spawnCells(
      engine,
      Array.from({ length: minimumParents }, (_, rank) => ({
        ...BLOOM,
        x: CENTER.x - 1 + rank,
        y: CENTER.y,
      })),
    );

    stepOnce(engine);

    const { board } = engine.state;
    expect(cellAt(board, CENTER.x, CENTER.y - 1)).toBeDefined();
    expect(cellAt(board, CENTER.x, CENTER.y + 1)).toBeDefined();
    // Un prix par floraison à laquelle il prend part.
    expect(points(engine, CENTER)).toBe(POINTS);
    expect(points(engine, { x: CENTER.x - 1, y: CENTER.y })).toBeLessThan(
      POINTS,
    );
  });

  it("does nothing with one parent too few", () => {
    const engine = start();
    ring(engine, minimumParents - 1);

    for (let cycle = 0; cycle < 5; cycle++) stepOnce(engine);

    expect(born(engine)).toEqual([]);
  });

  it("does not count a spent parent, nor a plain mushroom", () => {
    for (const other of [{ reproductionPoints: 0 }, { essenceId: "static" }]) {
      const engine = start();
      spawnCells(
        engine,
        spots(engine).map((spot, rank) => ({
          ...BLOOM,
          ...spot,
          ...(rank === 0 && other),
        })),
      );

      stepOnce(engine);

      expect(born(engine)).toEqual([]);
    }
  });

  it("waits for its parents to be adults", () => {
    const engine = start(GROWTH);
    ring(engine, minimumParents);

    for (let cycle = 1; cycle < GROWTH; cycle++) stepOnce(engine);
    expect(born(engine)).toEqual([]);

    stepOnce(engine);
    expect(born(engine)).toHaveLength(1 + minimumParents);
  });

  it("costs nothing to a parent without room for its offshoot", () => {
    const engine = start();
    const parents = ring(engine, minimumParents);
    const [stuck] = parents as [(typeof parents)[number]];
    const { board } = engine.state;
    // Tout ce qui l'entoure est pris, sauf la case du milieu.
    spawnCells(
      engine,
      around(engine, stuck)
        .filter(
          ({ x, y }) =>
            !cellAt(board, x, y) && !(x === CENTER.x && y === CENTER.y),
        )
        .map(({ x, y }) => ({ x, y })),
    );

    stepOnce(engine);

    expect(cellAt(board, CENTER.x, CENTER.y)).toBeDefined();
    expect(points(engine, stuck)).toBe(POINTS);
    // Le nouveau-né part du moins doté de ses parents, ceux qui ont payé.
    expect(points(engine, CENTER)).toBe(POINTS - 1);
  });

  it("fills the middle for free when no parent has room", () => {
    const engine = start();
    const parents = ring(engine, minimumParents);
    const { board } = engine.state;
    for (const parent of parents) {
      spawnCells(
        engine,
        around(engine, parent)
          .filter(
            ({ x, y }) =>
              !cellAt(board, x, y) && !(x === CENTER.x && y === CENTER.y),
          )
          .map(({ x, y }) => ({ x, y })),
      );
    }

    stepOnce(engine);

    expect(born(engine)).toHaveLength(1);
    for (const spot of [CENTER, ...parents]) {
      expect(points(engine, spot)).toBe(POINTS);
    }
  });

  it("goes on without a spent neighbor when enough others are fertile", () => {
    const engine = start();
    const parents = ring(engine, minimumParents);
    const spent = around(engine).find(
      ({ x, y }) => !cellAt(engine.state.board, x, y),
    )!;
    spawnCells(engine, [{ ...BLOOM, ...spent, reproductionPoints: 0 }]);

    stepOnce(engine);

    expect(points(engine, CENTER)).toBeGreaterThan(0);
    expect(points(engine, spent)).toBe(0);
    expect(points(engine, parents[0]!)).toBeLessThan(POINTS);
  });

  it("gives no offshoot when the enemy ties for the middle", () => {
    const engine = start();
    const circle = around(engine);
    const half = Math.floor(circle.length / 2);
    if (half < minimumParents) throw new Error("no tie possible");
    const { board } = engine.state;
    spawnCells(engine, [
      ...circle.slice(0, half).map((spot) => ({ ...BLOOM, ...spot })),
      ...circle.slice(half).map((spot) => ({ ...BLOOM, ...spot, ...RED })),
    ]);
    // Seule la case du milieu reste libre dans le voisinage.
    const taken = new Map<string, CellOffset>();
    for (const spot of circle) {
      for (const { x, y } of around(engine, spot)) {
        if (!cellAt(board, x, y) && !(x === CENTER.x && y === CENTER.y)) {
          taken.set(`${x},${y}`, { x, y });
        }
      }
    }
    spawnCells(engine, [...taken.values()]);

    stepOnce(engine);

    expect(cellAt(board, CENTER.x, CENTER.y)).toBeUndefined();
    expect(born(engine)).toEqual([]);
    for (const spot of circle) expect(points(engine, spot)).toBe(POINTS);
  });

  it("gives each allied player the offshoot of its own cell", () => {
    const engine = start();
    const ally = "p3";
    engine.addPlayer(ally, {
      teamId: engine.state.players.get("p1")!.teamId,
    });
    spawnCells(
      engine,
      spots(engine).map((spot, rank) => ({
        ...BLOOM,
        ...spot,
        ...(rank === 0 && { playerId: ally }),
      })),
    );

    stepOnce(engine);

    expect(
      born(engine).filter(({ playerId }) => playerId === ally),
    ).toHaveLength(1);
  });

  it("stops spreading when its Blooms carry Vitality and die of the cold", () => {
    const CYCLES = 1500;
    const engine = createTestEngine({
      size: 40,
      map: { gridKind },
      gameData: { growthCycles: { mushroom: GROWTH } },
    });
    spawnCells(
      engine,
      around(engine, { x: 20, y: 20 })
        .slice(0, minimumParents)
        .map((spot) => ({
          ...BLOOM,
          ...spot,
          reproductionPoints: 1,
          life: 25,
          maximumLife: 25,
          behaviors: [toBehaviorInstance(VITALITY_POWER.behavior)],
        })),
    );
    const started = engine.state.board.cells.size;
    let lastBirth = 0;
    let deaths = 0;
    let largest = started;
    for (let cycle = 1; cycle <= CYCLES; cycle++) {
      const before = new Set(
        [...engine.state.board.cells.values()].map(({ lifeId }) => lifeId),
      );
      stepOnce(engine);
      const after = [...engine.state.board.cells.values()];
      const births = after.filter(({ lifeId }) => !before.has(lifeId)).length;
      if (births > 0) lastBirth = cycle;
      deaths += before.size + births - after.length;
      largest = Math.max(largest, after.length);
    }

    expect(largest).toBeGreaterThan(started);
    expect(deaths).toBeGreaterThan(0);
    // La place que laissent les morts ne relance pas la colonie sans fin.
    expect(lastBirth).toBeLessThan((CYCLES * 2) / 3);
    expect(largest).toBeLessThan((40 * 40) / 2);
  });

  it("spreads past where it started, then stops by itself, the same way twice", () => {
    const run = () => {
      const engine = createTestEngine({
        size: 60,
        map: { gridKind },
        gameData: { growthCycles: { mushroom: GROWTH } },
      });
      // Sans le froid, qui ferait mourir la colonie avant la fin.
      spawnCells(
        engine,
        around(engine, { x: 30, y: 30 })
          .slice(0, minimumParents)
          .map((spot) => ({ ...BLOOM, ...spot, life: 1e6, maximumLife: 1e6 })),
      );
      const sizes: number[] = [];
      for (let cycle = 0; cycle < 80; cycle++) {
        stepOnce(engine);
        sizes.push(engine.state.board.cells.size);
      }
      return { sizes, positions: livingPositions(engine) };
    };
    const first = run();

    expect(Math.max(...first.sizes)).toBeGreaterThan(1 + 2 * minimumParents);
    // Loin des bords : c'est la reproductibilité qui l'arrête.
    expect(Math.max(...first.sizes)).toBeLessThan(60 * 60 * 0.25);
    expect(run()).toEqual(first);
  });
});
