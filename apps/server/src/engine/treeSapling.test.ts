import { describe, expect, it } from "vitest";
import { TREE_SAPLING_BEHAVIOR_ID } from "@/shared/content/catalogs/builtinBehaviors";
import { BIRTH_SHAPES } from "@/shared/content/birthShapes";
import type { CellOffset } from "@/shared/content/map/grid";
import { GRID_KINDS } from "@/shared/content/map/mapGrid";
import { RED_TEAM_ID } from "@/shared/content/roster";
import { gridOf, type CellState } from "./board/board";
import { matchContent } from "./content";
import type { GameEngine } from "./engine";
import {
  createTestEngine,
  RED_PLAYER,
  spawnCells,
  stepOnce,
} from "./Testing/fixtures";

/**
 * Le rejeton des arbres, joué pour de vrai sur chaque type de grille. Son
 * rythme et ses cases sont lus dans sa règle : les changer ne casse rien ici.
 */

const CENTER = { x: 4, y: 4 };
const TREE = { essenceId: "tree" };
const GROWTH = 3;

describe.each(GRID_KINDS)("the saplings of a tree on %s cells", (gridKind) => {
  const start = (growth = 0) =>
    createTestEngine({
      size: 9,
      map: { gridKind },
      gameData: { growthCycles: { tree: growth } },
    });
  const rule = matchContent(start().state).behaviors.get(
    TREE_SAPLING_BEHAVIOR_ID,
  );
  if (rule.kind !== "evolution.sapling") throw new Error("kind");
  const { every, offsets } = rule;

  const cycles = (engine: GameEngine, count: number) => {
    for (let cycle = 0; cycle < count; cycle++) stepOnce(engine);
  };
  const cellsOf = ({ state }: GameEngine) => [...state.board.cells.values()];
  const born = (engine: GameEngine) =>
    cellsOf(engine).filter(({ origin }) => origin === "evolution");
  const at = (engine: GameEngine, from: CellOffset, offset: CellOffset) =>
    gridOf(engine.state.board).translate(from, offset);
  const same = (a: CellOffset, b: CellOffset) => a.x === b.x && a.y === b.y;
  /** Occupe ces cases de cellules inertes. */
  const fill = (engine: GameEngine, spots: ReadonlyArray<CellOffset>) =>
    spawnCells(
      engine,
      spots.map(({ x, y }) => ({ x, y })),
    );
  const besides = (engine: GameEngine, from: CellOffset = CENTER) =>
    offsets.map((offset) => at(engine, from, offset));

  it("come one at a time, at their pace from its adult size", () => {
    const engine = start(GROWTH);
    const [tree] = spawnCells(engine, [{ ...CENTER, ...TREE }]);

    cycles(engine, GROWTH + every - 1);
    expect(born(engine)).toEqual([]);

    stepOnce(engine);
    const [first, ...others] = born(engine) as [CellState, ...CellState[]];
    expect(others).toEqual([]);
    expect(first).toMatchObject({
      ...TREE,
      playerId: tree!.playerId,
      teamId: tree!.teamId,
      bornAtCycle: engine.state.clock.cycle,
    });
    expect(besides(engine).some((spot) => same(spot, first))).toBe(true);

    cycles(engine, every - 1);
    expect(born(engine)).toHaveLength(1);
    stepOnce(engine);
    expect(born(engine)).toHaveLength(2);
  });

  it("make saplings of their own, from their own adult size", () => {
    const engine = start(GROWTH);
    // Sans reproduction de reste, le parent n'en fait qu'un.
    spawnCells(engine, [{ ...CENTER, ...TREE }]);
    cycles(engine, GROWTH + every);
    const [first] = born(engine);
    engine.state.board.cells.delete(
      gridOf(engine.state.board).indexOf(CENTER.x, CENTER.y),
    );

    cycles(engine, GROWTH + every - 1);
    expect(born(engine)).toEqual([first]);
    stepOnce(engine);
    expect(born(engine)).toHaveLength(2);
  });

  it("cost the tree a birth, and start with what it has left", () => {
    const engine = start();
    const cost = matchContent(engine.state).essences.get(
      "tree",
    ).reproductionCost;
    const [tree] = spawnCells(engine, [
      { ...CENTER, ...TREE, reproductionPoints: 2 * cost },
    ]);

    cycles(engine, every);
    expect(tree!.reproductionPoints).toBe(cost);
    expect(born(engine).map((cell) => cell.reproductionPoints)).toEqual([cost]);

    // Parent et rejeton ont chacun de quoi en faire un, puis plus rien.
    cycles(engine, every * 4);
    expect(born(engine)).toHaveLength(3);
    expect(cellsOf(engine).map((cell) => cell.reproductionPoints)).toEqual([
      0, 0, 0, 0,
    ]);
  });

  it("only take a free tile beside it, and wait without paying when there is none", () => {
    const engine = start();
    const [last, ...rest] = besides(engine);
    fill(engine, rest);
    const [wall] = fill(engine, [last!]);
    const [tree] = spawnCells(engine, [{ ...CENTER, ...TREE }]);
    const { reproductionPoints } = tree!;

    cycles(engine, every);
    expect(born(engine)).toEqual([]);
    expect(tree!.reproductionPoints).toBe(reproductionPoints);

    engine.state.board.cells.delete(
      gridOf(engine.state.board).indexOf(wall!.x, wall!.y),
    );
    cycles(engine, every);
    expect(born(engine)).toHaveLength(1);
    expect(same(born(engine)[0]!, last!)).toBe(true);
  });

  it("stay on the map when the tree is in a corner", () => {
    const engine = start();
    spawnCells(engine, [{ x: 0, y: 0, ...TREE }]);

    cycles(engine, every);

    expect(born(engine)).toHaveLength(1);
    const { x, y } = born(engine)[0]!;
    expect(gridOf(engine.state.board).contains(x, y)).toBe(true);
  });

  it("fall on any of the tiles beside it, and always the same in the same game", () => {
    /** Côté où tombe le rejeton d'un arbre posé ici, après cette attente. */
    const sideOf = (from: CellOffset, wait: number) => {
      const engine = start();
      cycles(engine, wait);
      spawnCells(engine, [{ ...from, ...TREE }]);
      cycles(engine, every);
      const [sapling] = born(engine);
      return besides(engine, from).findIndex((spot) => same(spot, sapling!));
    };
    const all = () =>
      [3, 4, 5].flatMap((x) =>
        [3, 4, 5].flatMap((y) =>
          [0, 1, 2, 3].map((wait) => sideOf({ x, y }, wait)),
        ),
      );

    const sides = all();
    expect([...new Set(sides)].sort()).toEqual(offsets.map((_, side) => side));
    expect(all()).toEqual(sides);
  });

  it("go to the team with the most left to give when two want the same tile", () => {
    const [offset] = offsets as [CellOffset];
    const winnerWith = (red: number) => {
      const engine = start();
      const spot = at(engine, CENTER, offset);
      const enemy = at(engine, spot, offset);
      spawnCells(engine, [
        { ...CENTER, ...TREE, reproductionPoints: 5 },
        {
          ...enemy,
          ...TREE,
          reproductionPoints: red,
          playerId: RED_PLAYER,
          teamId: RED_TEAM_ID,
        },
      ]);
      // La case entre eux est la seule libre à côté de chacun.
      const taken = [...besides(engine), ...besides(engine, enemy)].filter(
        (tile, rank, all) =>
          !same(tile, spot) &&
          all.findIndex((other) => same(other, tile)) === rank,
      );
      fill(engine, taken);
      cycles(engine, every);
      return born(engine).map(({ teamId }) => teamId);
    };

    expect(winnerWith(6)).toEqual([RED_TEAM_ID]);
    // À égalité, personne : la règle de toutes les naissances.
    expect(winnerWith(5)).toEqual([]);
  });

  it("are the only way a tree is born: no shape gives birth to one", () => {
    for (const shape of Object.values(BIRTH_SHAPES)) {
      const engine = start();
      spawnCells(
        engine,
        shape[gridKind].offsets.map((offset) => ({
          ...at(engine, CENTER, offset),
          ...TREE,
        })),
      );
      stepOnce(engine);
      expect(born(engine)).toEqual([]);
    }
  });
});
