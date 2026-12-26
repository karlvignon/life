import { describe, expect, it } from "vitest";
import type { LifecycleEffectsDefinition } from "../../content/behaviors";
import { addTileModifier } from "../attributes/modifiers";
import {
  BLUE_PLAYER,
  createTestEngineWith,
  rejectionOf,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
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

  it("refuse PLAYER_NOT_FOUND sans modifier l'état", () => {
    const engine = createTestEngineWith([]);
    spawnCells(engine, [{ x: 2, y: 2 }]);
    stepWithoutCycle(engine);

    expect(rejectionOf(engine, { ...CLEAR, playerId: "ghost" })).toBe(
      "PLAYER_NOT_FOUND",
    );
  });
});
