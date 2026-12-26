import { describe, expect, it } from "vitest";
import { createBoard, createCell, insertCell, type BoardState } from "./board";
import { freeTargets, placementIssue } from "./placement";

function boardWith(essenceId: string, x: number, y: number): BoardState {
  const board = createBoard(5, 5);
  insertCell(
    board,
    createCell(
      board,
      {
        x,
        y,
        essenceId,
        life: 1,
        maximumLife: 1,
        reproductionPoints: 0,
        playerId: "p1",
        teamId: "blue",
        rotationDegrees: 0,
        behaviors: [],
        origin: "card",
      },
      0,
    ),
  );
  return board;
}

describe("placementIssue", () => {
  it("accepts a placement that has at least one empty cell", () => {
    const board = boardWith("flora", 1, 1);
    expect(placementIssue(board, [{ x: 0, y: 0 }])).toBeNull();
    // La case vivante sera sautée : l'autre suffit.
    expect(
      placementIssue(board, [
        { x: 1, y: 1 },
        { x: 0, y: 0 },
      ]),
    ).toBeNull();
  });

  it.each([
    ["PLACEMENT_EMPTY", []],
    ["CELL_OUT_OF_BOUNDS", [{ x: 5, y: 0 }]],
    ["CELL_OUT_OF_BOUNDS", [{ x: 0, y: -1 }]],
    [
      "CELL_DUPLICATED",
      [
        { x: 2, y: 2 },
        { x: 2, y: 2 },
      ],
    ],
    // Aucune case vide : il n'y aurait rien à poser.
    ["CELL_OCCUPIED", [{ x: 1, y: 1 }]],
  ] as const)("refuses with %s", (code, targets) => {
    expect(placementIssue(boardWith("flora", 1, 1), targets)).toBe(code);
  });

  it("refuses a cell outside the grid even when the others would fit", () => {
    const board = boardWith("flora", 1, 1);
    expect(
      placementIssue(board, [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
        { x: 9, y: 9 },
      ]),
    ).toBe("CELL_OUT_OF_BOUNDS");
  });
});

describe("freeTargets", () => {
  it("keeps the empty cells, in order, with what they carry", () => {
    const board = boardWith("flora", 1, 1);
    const targets = [
      { x: 2, y: 1, tag: "right" },
      { x: 1, y: 1, tag: "taken" },
      { x: 0, y: 1, tag: "left" },
    ];

    expect(freeTargets(board, targets)).toEqual([targets[0], targets[2]]);
  });

  it("skips a living cell whatever its essence", () => {
    const board = boardWith("mushroom", 1, 1);
    expect(freeTargets(board, [{ x: 1, y: 1 }])).toEqual([]);
  });
});
