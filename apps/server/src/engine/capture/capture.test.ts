import { describe, expect, it } from "vitest";
import type { CaptureCondition } from "@/shared/content/behaviors";
import { NEUTRAL_PLAYER_ID } from "@/shared/content/players";
import { RED_TEAM_ID } from "@/shared/content/roster";
import { NEUTRAL_TEAM_ID } from "@/shared/content/teams";
import { removeCell } from "../board/board";
import {
  BLUE_PLAYER,
  createTestEngine,
  RED_PLAYER,
  spawnCells,
  surround,
} from "../Testing/fixtures";
import { captorOf, captureStep, surroundingPlayer } from "./capture";

const CYCLES = 3;
const SURROUNDED: CaptureCondition = { type: "surrounded", cycles: CYCLES };

function setup(x = 3, y = 3) {
  const engine = createTestEngine();
  const [cell] = spawnCells(engine, [
    { x, y, playerId: NEUTRAL_PLAYER_ID, teamId: NEUTRAL_TEAM_ID },
  ]);
  return { engine, board: engine.state.board, cell: cell! };
}

describe("surroundingPlayer", () => {
  it("is the player who owns all eight neighbours", () => {
    const { engine, board, cell } = setup();
    surround(engine, 3, 3);

    expect(surroundingPlayer(board, cell)).toBe(BLUE_PLAYER);
    expect(captorOf(board, cell, SURROUNDED)).toBe(BLUE_PLAYER);
  });

  it("is nobody while a neighbour is missing", () => {
    const { engine, board, cell } = setup();
    const neighbors = surround(engine, 3, 3);
    expect(neighbors).toHaveLength(8);

    removeCell(board, neighbors[0]!);

    expect(surroundingPlayer(board, cell)).toBeNull();
  });

  it("is nobody when two players share the neighbours, even of one team", () => {
    const { engine, board, cell } = setup();
    const neighbors = surround(engine, 3, 3);
    engine.addPlayer("ally", { teamId: neighbors[0]!.teamId });

    neighbors[0]!.playerId = "ally";
    expect(surroundingPlayer(board, cell)).toBeNull();

    neighbors[0]!.playerId = RED_PLAYER;
    neighbors[0]!.teamId = RED_TEAM_ID;
    expect(surroundingPlayer(board, cell)).toBeNull();
  });

  it("does not count a neighbour that belongs to nobody", () => {
    const { engine, board, cell } = setup();
    spawnCells(engine, [
      { x: 2, y: 2, playerId: NEUTRAL_PLAYER_ID, teamId: NEUTRAL_TEAM_ID },
    ]);
    surround(engine, 3, 3);

    expect(surroundingPlayer(board, cell)).toBeNull();
  });

  it.each([
    [0, 0],
    [3, 0],
    [6, 3],
  ])("is nobody for a cell on the edge, at (%i,%i)", (x, y) => {
    const { engine, board, cell } = setup(x, y);
    surround(engine, x, y);

    expect(surroundingPlayer(board, cell)).toBeNull();
  });
});

describe("surroundingPlayer, on a map of hexagonal cells", () => {
  function setupHex() {
    const engine = createTestEngine({ map: { gridKind: "hex" } });
    const [cell] = spawnCells(engine, [
      { x: 3, y: 3, playerId: NEUTRAL_PLAYER_ID, teamId: NEUTRAL_TEAM_ID },
    ]);
    return { engine, board: engine.state.board, cell: cell! };
  }

  it("is the player who owns the six neighbours", () => {
    const { engine, board, cell } = setupHex();
    const neighbors = surround(engine, 3, 3);

    expect(neighbors.map(({ x, y }) => `${x},${y}`)).toEqual([
      "3,2",
      "4,2",
      "2,3",
      "4,3",
      "3,4",
      "4,4",
    ]);
    expect(surroundingPlayer(board, cell)).toBe(BLUE_PLAYER);

    removeCell(board, neighbors[0]!);
    expect(surroundingPlayer(board, cell)).toBeNull();
  });

  it("ignores a cell that only touches by a corner on a square map", () => {
    const { engine, board, cell } = setupHex();
    // (2,2) et (2,4) sont voisines de (3,3) sur une carte carrée, pas ici.
    spawnCells(engine, [
      { x: 2, y: 2, playerId: RED_PLAYER, teamId: RED_TEAM_ID },
      { x: 2, y: 4, playerId: RED_PLAYER, teamId: RED_TEAM_ID },
    ]);
    surround(engine, 3, 3);

    expect(surroundingPlayer(board, cell)).toBe(BLUE_PLAYER);
  });
});

describe("captureStep", () => {
  const progress = (playerId: string, cycles: number) =>
    ({ kind: "capture-progress", playerId, cycles }) as const;

  it("counts the cycles a player keeps filling the condition", () => {
    expect(
      captureStep(NEUTRAL_PLAYER_ID, BLUE_PLAYER, undefined, SURROUNDED),
    ).toEqual({ type: "progress", playerId: BLUE_PLAYER, cycles: 1 });
    expect(
      captureStep(
        NEUTRAL_PLAYER_ID,
        BLUE_PLAYER,
        progress(BLUE_PLAYER, 1),
        SURROUNDED,
      ),
    ).toEqual({ type: "progress", playerId: BLUE_PLAYER, cycles: 2 });
  });

  it("captures on the cycle that completes the count", () => {
    expect(
      captureStep(
        NEUTRAL_PLAYER_ID,
        BLUE_PLAYER,
        progress(BLUE_PLAYER, CYCLES - 1),
        SURROUNDED,
      ),
    ).toEqual({ type: "captured", playerId: BLUE_PLAYER });
    expect(
      captureStep(NEUTRAL_PLAYER_ID, BLUE_PLAYER, undefined, {
        type: "surrounded",
        cycles: 1,
      }),
    ).toEqual({ type: "captured", playerId: BLUE_PLAYER });
  });

  it("starts over for a player who takes the place of another", () => {
    expect(
      captureStep(
        NEUTRAL_PLAYER_ID,
        RED_PLAYER,
        progress(BLUE_PLAYER, CYCLES - 1),
        SURROUNDED,
      ),
    ).toEqual({ type: "progress", playerId: RED_PLAYER, cycles: 1 });
  });

  it("does nothing when nobody fills the condition, or only the owner", () => {
    expect(
      captureStep(
        NEUTRAL_PLAYER_ID,
        null,
        progress(BLUE_PLAYER, CYCLES - 1),
        SURROUNDED,
      ),
    ).toEqual({ type: "idle" });
    expect(
      captureStep(BLUE_PLAYER, BLUE_PLAYER, undefined, SURROUNDED),
    ).toEqual({ type: "idle" });
  });

  it("ignores the progress of another behavior", () => {
    expect(
      captureStep(
        NEUTRAL_PLAYER_ID,
        BLUE_PLAYER,
        { kind: "sequence-cursor", cursor: CYCLES },
        SURROUNDED,
      ),
    ).toEqual({ type: "progress", playerId: BLUE_PLAYER, cycles: 1 });
  });
});
