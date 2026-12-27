import { describe, expect, it } from "vitest";
import type { LifecycleEffectsDefinition } from "@/shared/content/behaviors";
import {
  SACRED_TREE_CAPTURE_BEHAVIOR,
  SACRED_TREE_CAPTURE_CYCLES,
  SACRED_TREE_FIXTURE,
  SPAWN_FIXTURE,
} from "@/shared/content/fixtures";
import type { MatchLayout } from "@/shared/content/matchLayout";
import { NEUTRAL_PLAYER_ID } from "@/shared/content/players";
import { addTileModifier } from "../attributes/modifiers";
import { cellAt, dropSpore, indexOf } from "../board/board";
import { pointsOf } from "../objectives/objectives";
import {
  BLUE_PLAYER,
  createTestEngine,
  createTestEngineWith,
  RED_PLAYER,
  rejectionOf,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
  surround,
} from "../Testing/fixtures";
import type { Command } from "../types";

const CLEAR: Command = {
  type: "clearMap",
  playerId: BLUE_PLAYER,
  commandId: "c1",
};

/** À sa mort, la cellule en fait naître une autre à sa droite. */
const HEIR: LifecycleEffectsDefinition = {
  id: "test-heir",
  kind: "lifecycle.effects",
  inheritableScore: 0,
  onDeath: [
    { type: "spawn-essence", target: { x: 1, y: 0 }, essenceId: "static" },
  ],
};

describe("clearMap", () => {
  it("vide la carte sans effet de mort et l'annonce à tous", () => {
    const engine = createTestEngineWith([HEIR]);
    spawnCells(engine, [
      {
        x: 2,
        y: 2,
        behaviors: [{ behaviorId: HEIR.id, inheritanceRemaining: 0 }],
      },
      { x: 4, y: 4 },
    ]);
    stepWithoutCycle(engine);

    const result = stepOnce(engine, [CLEAR]);

    expect(result.events).toEqual([
      { playerId: null, type: "mapCleared", payload: {} },
    ]);
    expect(engine.state.board.cells.size).toBe(0);
    // Les cases vidées sont signalées à la projection.
    expect([...result.touchedCells].sort()).toEqual([2 * 7 + 2, 4 * 7 + 4]);
  });

  it("retire tous les modificateurs, même permanents, sans réutiliser leurs rangs", () => {
    const engine = createTestEngineWith([]);
    const [source] = spawnCells(engine, [{ x: 1, y: 1 }]);
    addTileModifier(engine.state.attributes, 3, 3, {
      key: "test",
      attribute: "degrees",
      operation: "add",
      value: 5,
      sourceLifeId: source!.lifeId,
      sourceEssenceId: source!.essenceId,
      sourceX: source!.x,
      sourceY: source!.y,
    });
    const { sequence } = engine.state.attributes;
    const { lifeSequence } = engine.state.board;

    const result = stepWithoutCycle(engine, [CLEAR]);

    expect(engine.state.attributes.modifiers.size).toBe(0);
    expect(result.touchedModifiers).toEqual(new Set([sequence]));
    // Ni un rang ni un numéro de vie ne désignent deux choses dans une partie.
    expect(engine.state.attributes.sequence).toBe(sequence);
    expect(engine.state.board.lifeSequence).toBe(lifeSequence);
    const [reborn] = spawnCells(engine, [{ x: 1, y: 1 }]);
    expect(reborn!.lifeId).not.toBe(source!.lifeId);
  });

  it("retire tous les spores, et le signale à la projection", () => {
    const engine = createTestEngineWith([]);
    const { board } = engine.state;
    const blue = engine.state.players.get(BLUE_PLAYER)!;
    const red = engine.state.players.get(RED_PLAYER)!;
    dropSpore(board, 1, 1, { playerId: blue.id, teamId: blue.teamId });
    dropSpore(board, 5, 2, { playerId: red.id, teamId: red.teamId });
    stepWithoutCycle(engine);

    const result = stepWithoutCycle(engine, [CLEAR]);

    expect(board.spores.size).toBe(0);
    expect(result.touchedSpores).toEqual(
      new Set([indexOf(board, 1, 1), indexOf(board, 5, 2)]),
    );
  });

  it("repose les fixtures de départ, les sacred-trees de nouveau à personne", () => {
    const layout: MatchLayout = {
      spawns: [
        { playerId: BLUE_PLAYER, x: 1, y: 1 },
        { playerId: RED_PLAYER, x: 7, y: 7 },
      ],
      sacredTrees: [{ x: 4, y: 4 }],
    };
    const engine = createTestEngine({ size: 9 });
    const { state } = engine;
    engine.placeFixtures(layout);
    surround(engine, 4, 4);
    for (let cycle = 0; cycle < SACRED_TREE_CAPTURE_CYCLES; cycle++) {
      stepOnce(engine);
    }
    const captured = cellAt(state.board, 4, 4)!;
    expect(captured.playerId).toBe(BLUE_PLAYER);
    expect(pointsOf(state.objectives, BLUE_PLAYER)).toBeGreaterThan(0);

    stepWithoutCycle(engine, [CLEAR]);

    // Il ne reste que les fixtures, telles qu'au lancement.
    expect(state.board.cells.size).toBe(
      layout.spawns.length + layout.sacredTrees.length,
    );
    for (const { playerId, x, y } of layout.spawns) {
      expect(cellAt(state.board, x, y)).toMatchObject({
        essenceId: SPAWN_FIXTURE.essenceId,
        playerId,
      });
    }
    const tree = cellAt(state.board, 4, 4)!;
    expect(tree).toMatchObject({
      essenceId: SACRED_TREE_FIXTURE.essenceId,
      playerId: NEUTRAL_PLAYER_ID,
    });
    expect(tree.behaviors.map(({ behaviorId }) => behaviorId)).toEqual([
      SACRED_TREE_CAPTURE_BEHAVIOR.id,
    ]);
    // Une autre vie que celle d'avant, et plus aucun point.
    expect(tree.lifeId).not.toBe(captured.lifeId);
    expect(pointsOf(state.objectives, BLUE_PLAYER)).toBe(0);
  });

  it("refuse PLAYER_NOT_FOUND sans modifier l'état", () => {
    const engine = createTestEngineWith([]);
    spawnCells(engine, [{ x: 2, y: 2 }]);
    stepWithoutCycle(engine);

    expect(rejectionOf(engine, { ...CLEAR, playerId: "ghost" })).toBe(
      "PLAYER_NOT_FOUND",
    );
  });
});
