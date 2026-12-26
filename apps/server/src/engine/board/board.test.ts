import { describe, expect, it } from "vitest";
import {
  cellAt,
  cellSeedIssue,
  createBoard,
  createCell,
  insertCell,
  removeCell,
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
    ...overrides,
  };
}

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
