import { describe, expect, it } from "vitest";
import { createBoard, createCell, insertCell, type BoardState } from "./board";
import { placementIssue } from "./placement";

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
      },
      0,
    ),
  );
  return board;
}

describe("placementIssue", () => {
  it("accepts empty cells and cells already holding the same essence", () => {
    const board = boardWith("flora", 1, 1);
    expect(
      placementIssue(board, [
        { x: 0, y: 0, essenceId: "flora" },
        { x: 1, y: 1, essenceId: "flora" },
      ]),
    ).toBeNull();
  });

  it("checks each cell against its own essence", () => {
    const board = boardWith("flora", 1, 1);
    expect(
      placementIssue(board, [
        { x: 0, y: 0, essenceId: "mushroom" },
        { x: 1, y: 1, essenceId: "flora" },
      ]),
    ).toBeNull();
    expect(
      placementIssue(board, [
        { x: 0, y: 0, essenceId: "flora" },
        { x: 1, y: 1, essenceId: "mushroom" },
      ]),
    ).toBe("ESSENCE_CONFLICT");
  });

  it.each([
    ["PLACEMENT_EMPTY", []],
    ["CELL_OUT_OF_BOUNDS", [{ x: 5, y: 0, essenceId: "flora" }]],
    ["CELL_OUT_OF_BOUNDS", [{ x: 0, y: -1, essenceId: "flora" }]],
    [
      "CELL_DUPLICATED",
      [
        { x: 2, y: 2, essenceId: "flora" },
        { x: 2, y: 2, essenceId: "flora" },
      ],
    ],
    ["ESSENCE_CONFLICT", [{ x: 1, y: 1, essenceId: "mushroom" }]],
  ] as const)("refuses with %s", (code, targets) => {
    expect(placementIssue(boardWith("flora", 1, 1), targets)).toBe(code);
  });

  it("reports the first refusal in the order of the cells", () => {
    const board = boardWith("flora", 1, 1);
    expect(
      placementIssue(board, [
        { x: 1, y: 1, essenceId: "mushroom" },
        { x: 9, y: 9, essenceId: "flora" },
      ]),
    ).toBe("ESSENCE_CONFLICT");
  });
});
