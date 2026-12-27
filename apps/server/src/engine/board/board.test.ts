import { describe, expect, it } from "vitest";
import {
  cellAt,
  cellSeedIssue,
  createBoard,
  clearSpores,
  createCell,
  dropSpore,
  gridOf,
  insertCell,
  removeCell,
  removeSpore,
  sporeAt,
  type CellSeed,
} from "./board";

function seed(overrides: Partial<CellSeed> = {}): CellSeed {
  return {
    x: 1,
    y: 2,
    essenceId: "static",
    life: 10,
    maximumLife: 10,
    reproductionPoints: 3,
    playerId: "p1",
    teamId: "blue",
    rotationDegrees: 0,
    behaviors: [],
    origin: "card",
    ...overrides,
  };
}

describe("gridOf", () => {
  it("is the square grid of the board unless the board says otherwise", () => {
    const board = createBoard(4, 3);

    expect(board.kind).toBe("square");
    expect(gridOf(board)).toMatchObject({
      kind: "square",
      width: 4,
      height: 3,
    });
    expect(gridOf(board).neighborOffsets).toHaveLength(8);
  });

  it("is the grid of the kind the board was created with", () => {
    const board = createBoard(4, 3, "hex");

    expect(gridOf(board)).toMatchObject({ kind: "hex", width: 4, height: 3 });
    expect(gridOf(board).neighborOffsets).toHaveLength(6);
  });

  it("is built once per board, and found again from a copy of the board", () => {
    const board = createBoard(4, 3, "hex");
    const copy = structuredClone(board);

    expect(gridOf(board)).toBe(gridOf(board));
    expect(gridOf(copy)).not.toBe(gridOf(board));
    expect(gridOf(copy)).toMatchObject({ kind: "hex", width: 4, height: 3 });
  });
});

describe("board", () => {
  it("gives each life its own id, in the order cells are created", () => {
    const board = createBoard(4, 4);
    const first = createCell(board, seed(), 7);
    const second = createCell(board, seed({ x: 2 }), 7);

    expect(first.lifeId).not.toBe(second.lifeId);
    expect(first).toMatchObject({ bornAtCycle: 7, newborn: true });
    expect(board.lifeSequence).toBe(2);
    // Créer ne pose pas : la case reste vide.
    expect(board.cells.size).toBe(0);
  });

  it("notes the cells that appear and disappear", () => {
    const board = createBoard(4, 4);
    const cell = createCell(board, seed(), 0);

    insertCell(board, cell);
    expect(cellAt(board, 1, 2)).toBe(cell);
    expect([...board.touched]).toEqual([2 * 4 + 1]);

    board.touched.clear();
    expect(removeCell(board, cell)).toBe(true);
    expect(cellAt(board, 1, 2)).toBeUndefined();
    expect([...board.touched]).toEqual([2 * 4 + 1]);
    // Elle n'y est plus : rien à retirer.
    expect(removeCell(board, cell)).toBe(false);
  });

  it("refuses two cells on the same tile and a cell outside the grid", () => {
    const board = createBoard(4, 4);
    insertCell(board, createCell(board, seed(), 0));

    expect(() => insertCell(board, createCell(board, seed(), 0))).toThrow();
    expect(() => createCell(board, seed({ x: 4 }), 0)).toThrow(RangeError);
    expect(cellAt(board, 4, 0)).toBeUndefined();
  });

  it("iterates cells in birth order, a reborn tile coming last", () => {
    const board = createBoard(4, 4);
    const first = createCell(board, seed({ x: 0, y: 0 }), 0);
    const second = createCell(board, seed({ x: 3, y: 3 }), 0);
    insertCell(board, second);
    insertCell(board, first);
    removeCell(board, second);
    const reborn = createCell(board, seed({ x: 3, y: 3 }), 1);
    insertCell(board, reborn);

    expect([...board.cells.values()]).toEqual([first, reborn]);
  });

  it.each<[string, Partial<CellSeed>]>([
    ["a fractional coordinate", { x: 0.5 }],
    ["a life above the maximum life", { life: 11 }],
    ["a negative life", { life: -1 }],
    ["a non-finite attribute", { reproductionPoints: Number.NaN }],
    ["an empty essence", { essenceId: " " }],
    ["an empty owner", { playerId: "" }],
    [
      "the same behavior twice",
      {
        behaviors: [
          { behaviorId: "a", inheritanceRemaining: 0 },
          { behaviorId: "a", inheritanceRemaining: 0 },
        ],
      },
    ],
    [
      "an invalid inheritance budget",
      { behaviors: [{ behaviorId: "a", inheritanceRemaining: -2 }] },
    ],
  ])("refuses to create a cell with %s", (_label, overrides) => {
    expect(cellSeedIssue(seed(overrides))).not.toBeNull();
    expect(() => createCell(createBoard(4, 4), seed(overrides), 0)).toThrow(
      RangeError,
    );
  });

  it("accepts a valid cell", () => {
    expect(cellSeedIssue(seed())).toBeNull();
  });
});

describe("board spores", () => {
  const blue = { playerId: "p1", teamId: "blue" };
  const red = { playerId: "p2", teamId: "red" };

  it("drops a spore on a free tile and notes the tile", () => {
    const board = createBoard(4, 4);

    expect(dropSpore(board, 1, 2, blue)).toBe(true);

    expect(sporeAt(board, 1, 2)).toEqual(blue);
    expect([...board.touchedSpores]).toEqual([1 + 2 * 4]);
    // Un spore n'est pas une cellule : la case reste libre.
    expect(cellAt(board, 1, 2)).toBeUndefined();
  });

  it("refuses a spore outside the grid or on a tile a cell holds", () => {
    const board = createBoard(4, 4);
    insertCell(board, createCell(board, seed(), 0));

    expect(dropSpore(board, 1, 2, blue)).toBe(false);
    expect(dropSpore(board, 4, 0, blue)).toBe(false);
    expect(dropSpore(board, 0, -1, blue)).toBe(false);

    expect(board.spores.size).toBe(0);
    expect(board.touchedSpores.size).toBe(0);
    expect(sporeAt(board, 4, 0)).toBeUndefined();
  });

  it("keeps one spore per tile: the last one dropped wins", () => {
    const board = createBoard(4, 4);
    dropSpore(board, 1, 2, blue);
    board.touchedSpores.clear();

    // Le même spore, redéposé : rien n'a changé.
    dropSpore(board, 1, 2, blue);
    expect(board.touchedSpores.size).toBe(0);

    dropSpore(board, 1, 2, red);
    expect(sporeAt(board, 1, 2)).toEqual(red);
    expect(board.spores.size).toBe(1);
    expect(board.touchedSpores.size).toBe(1);
  });

  it("erases the spore of a tile a cell is placed on, whatever its team", () => {
    const board = createBoard(4, 4);
    dropSpore(board, 1, 2, red);
    dropSpore(board, 3, 3, red);
    board.touchedSpores.clear();

    insertCell(board, createCell(board, seed(), 0));

    expect(sporeAt(board, 1, 2)).toBeUndefined();
    expect(sporeAt(board, 3, 3)).toEqual(red);
    expect([...board.touchedSpores]).toEqual([1 + 2 * 4]);
  });

  it("removes one spore, or all of them, and notes each tile", () => {
    const board = createBoard(4, 4);
    dropSpore(board, 0, 0, blue);
    dropSpore(board, 1, 0, blue);
    dropSpore(board, 2, 0, red);
    board.touchedSpores.clear();

    expect(removeSpore(board, 0)).toBe(true);
    expect(removeSpore(board, 0)).toBe(false);
    expect([...board.touchedSpores]).toEqual([0]);

    clearSpores(board);
    expect(board.spores.size).toBe(0);
    expect([...board.touchedSpores].sort()).toEqual([0, 1, 2]);
  });
});
