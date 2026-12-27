import { describe, expect, it } from "vitest";
import { indexOf } from "../board/board";
import { waypointOf } from "../board/waypoints";
import {
  BLUE_PLAYER,
  RED_PLAYER,
  createTestEngine,
  rejectionOf,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { Command } from "../types";

function setWaypoint(
  position: { x: number; y: number } | null,
  playerId = BLUE_PLAYER,
): Command {
  return { type: "setWaypoint", playerId, commandId: "c1", position };
}

describe("setWaypoint", () => {
  it("pose le waypoint du joueur sur la case, et sur aucune autre", () => {
    const engine = createTestEngine();
    const { board } = engine.state;
    expect(waypointOf(board, BLUE_PLAYER)).toBeUndefined();

    stepWithoutCycle(engine, [setWaypoint({ x: 4, y: 2 })]);

    expect(waypointOf(board, BLUE_PLAYER)?.index).toBe(indexOf(board, 4, 2));
    expect(waypointOf(board, RED_PLAYER)).toBeUndefined();
  });

  it("le pose aussi sur une case occupée, sans rien y changer", () => {
    const engine = createTestEngine();
    spawnCells(engine, [{ x: 3, y: 3 }]);
    // Un pas à vide d'abord : la cellule n'est plus une nouveau-née.
    stepWithoutCycle(engine);
    const before = structuredClone(engine.state.board.cells);

    stepWithoutCycle(engine, [setWaypoint({ x: 3, y: 3 })]);

    expect(waypointOf(engine.state.board, BLUE_PLAYER)?.index).toBe(
      indexOf(engine.state.board, 3, 3),
    );
    expect(engine.state.board.cells).toEqual(before);
  });

  it("donne à chaque joueur le sien, même sur la même case", () => {
    const engine = createTestEngine();
    const { board } = engine.state;

    stepWithoutCycle(engine, [
      setWaypoint({ x: 1, y: 1 }),
      setWaypoint({ x: 1, y: 1 }, RED_PLAYER),
    ]);
    stepWithoutCycle(engine, [setWaypoint({ x: 5, y: 5 }, RED_PLAYER)]);

    expect(waypointOf(board, BLUE_PLAYER)?.index).toBe(indexOf(board, 1, 1));
    expect(waypointOf(board, RED_PLAYER)?.index).toBe(indexOf(board, 5, 5));
  });

  it("le déplace : chaque pose porte un nouveau numéro", () => {
    const engine = createTestEngine();
    const { board } = engine.state;
    stepWithoutCycle(engine, [setWaypoint({ x: 1, y: 1 })]);
    const first = waypointOf(board, BLUE_PLAYER)!;

    stepWithoutCycle(engine, [setWaypoint({ x: 2, y: 1 })]);
    const moved = waypointOf(board, BLUE_PLAYER)!;
    expect(moved.index).toBe(indexOf(board, 2, 1));
    expect(moved.revision).not.toBe(first.revision);

    // Reposé où il était, puis de nouveau ailleurs : jamais un numéro déjà vu.
    stepWithoutCycle(engine, [setWaypoint({ x: 1, y: 1 })]);
    const back = waypointOf(board, BLUE_PLAYER)!;
    expect(back.index).toBe(first.index);
    expect([first.revision, moved.revision]).not.toContain(back.revision);
  });

  it("ne change rien quand il est posé où il est déjà", () => {
    const engine = createTestEngine();
    const { board } = engine.state;
    stepWithoutCycle(engine, [setWaypoint({ x: 1, y: 1 })]);
    const first = waypointOf(board, BLUE_PLAYER)!;

    stepWithoutCycle(engine, [setWaypoint({ x: 1, y: 1 })]);

    expect(waypointOf(board, BLUE_PLAYER)).toEqual(first);
  });

  it("le retire, et ne refuse pas de retirer ce qui n'est pas posé", () => {
    const engine = createTestEngine();
    const { board } = engine.state;
    stepWithoutCycle(engine, [setWaypoint({ x: 1, y: 1 })]);

    expect(stepWithoutCycle(engine, [setWaypoint(null)]).rejections).toEqual(
      [],
    );
    expect(waypointOf(board, BLUE_PLAYER)).toBeUndefined();
    expect(stepWithoutCycle(engine, [setWaypoint(null)]).rejections).toEqual(
      [],
    );
  });

  it("survit au vidage de la carte : c'est une intention du joueur", () => {
    const engine = createTestEngine();
    const { board } = engine.state;
    stepWithoutCycle(engine, [setWaypoint({ x: 4, y: 2 })]);

    stepOnce(engine, [
      { type: "clearMap", playerId: BLUE_PLAYER, commandId: "c2" },
    ]);

    expect(waypointOf(board, BLUE_PLAYER)?.index).toBe(indexOf(board, 4, 2));
  });

  it("refuse CELL_OUT_OF_BOUNDS hors de la carte, sans modifier l'état", () => {
    const engine = createTestEngine({ size: 7 });
    for (const position of [
      { x: -1, y: 0 },
      { x: 0, y: -1 },
      { x: 7, y: 0 },
      { x: 0, y: 7 },
    ]) {
      expect(rejectionOf(engine, setWaypoint(position))).toBe(
        "CELL_OUT_OF_BOUNDS",
      );
    }
  });

  it("refuse PLAYER_NOT_FOUND sans modifier l'état", () => {
    const engine = createTestEngine();
    expect(rejectionOf(engine, setWaypoint({ x: 1, y: 1 }, "ghost"))).toBe(
      "PLAYER_NOT_FOUND",
    );
  });
});
