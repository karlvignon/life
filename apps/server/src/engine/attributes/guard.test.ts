import { describe, expect, it } from "vitest";
import { ATTRIBUTES } from "@/shared/content/attributes";
import { RED_TEAM_ID } from "@/shared/content/roster";
import { removeCell, type CellSeed, type CellState } from "../board/board";
import type { GameEngine } from "../engine";
import { createTestEngine, RED_PLAYER, spawnCells } from "../Testing/fixtures";
import { guardOf, NO_GUARD } from "./guard";
import { addTileModifier } from "./modifiers";

const WIDTH = 5;
/** Part de garde des tests : deux gardiens tiennent sous le plafond. */
const SHARE = ATTRIBUTES.guard.maximum / 4;

function spawn(engine: GameEngine, cell: Partial<CellSeed> = {}): CellState {
  return spawnCells(engine, [{ x: 2, y: 2, ...cell }])[0]!;
}

/** `guardian` garde la case `(x, y)` : il y pose sa part de `guard`. */
function guards(
  engine: GameEngine,
  guardian: Readonly<CellState>,
  { x, y }: { x: number; y: number },
  value = SHARE,
  key = "guardian",
): void {
  addTileModifier(engine.state.attributes, x, y, {
    key,
    attribute: "guard",
    operation: "add",
    value,
    sourceLifeId: guardian.lifeId,
    sourceEssenceId: guardian.essenceId,
    sourceX: guardian.x,
    sourceY: guardian.y,
  });
}

describe("guardOf", () => {
  it("finds nobody on a tile without guard", () => {
    const engine = createTestEngine({ size: WIDTH });
    const cell = spawn(engine);
    const neighbour = spawn(engine, { x: 1, y: 2 });
    // Un autre attribut de la case ne garde rien.
    addTileModifier(engine.state.attributes, cell.x, cell.y, {
      key: "shade",
      attribute: "degrees",
      operation: "add",
      value: -2,
      sourceLifeId: neighbour.lifeId,
      sourceEssenceId: neighbour.essenceId,
      sourceX: neighbour.x,
      sourceY: neighbour.y,
    });

    expect(guardOf(engine.state, cell)).toBe(NO_GUARD);
  });

  it("names the ally that placed the guard, and the share it diverts", () => {
    const engine = createTestEngine({ size: WIDTH });
    const cell = spawn(engine);
    const guardian = spawn(engine, { x: 1, y: 2 });
    guards(engine, guardian, cell);

    expect(guardOf(engine.state, cell)).toEqual({
      share: SHARE,
      guardians: [{ cell: guardian, weight: SHARE }],
    });
  });

  it("adds up the guardians, each with its own weight, up to the cap of the attribute", () => {
    const engine = createTestEngine({ size: WIDTH });
    const cell = spawn(engine);
    const first = spawn(engine, { x: 1, y: 2 });
    const second = spawn(engine, { x: 3, y: 2 });
    const cap = ATTRIBUTES.guard.maximum;
    guards(engine, first, cell, cap / 2);
    guards(engine, second, cell, cap / 4);

    expect(guardOf(engine.state, cell)).toEqual({
      share: (cap * 3) / 4,
      guardians: [
        { cell: first, weight: cap / 2 },
        { cell: second, weight: cap / 4 },
      ],
    });

    // Une troisième garde dépasse le plafond : la part s'y arrête.
    guards(engine, second, cell, cap, "second-guard");
    const guard = guardOf(engine.state, cell);
    expect(guard.share).toBe(cap);
    expect(guard.guardians.map(({ weight }) => weight)).toEqual([cap / 2, cap]);
  });

  it("ignores a guard placed by the other team", () => {
    const engine = createTestEngine({ size: WIDTH });
    const cell = spawn(engine);
    const enemy = spawn(engine, {
      x: 1,
      y: 2,
      playerId: RED_PLAYER,
      teamId: RED_TEAM_ID,
    });
    const ally = spawn(engine, { x: 3, y: 2 });
    guards(engine, enemy, cell, SHARE * 2);

    expect(guardOf(engine.state, cell)).toBe(NO_GUARD);

    // Sa garde ne compte ni dans la part détournée ni dans son partage.
    guards(engine, ally, cell);
    expect(guardOf(engine.state, cell)).toEqual({
      share: SHARE,
      guardians: [{ cell: ally, weight: SHARE }],
    });
  });

  it("ignores a guard that outlived its guardian", () => {
    const engine = createTestEngine({ size: WIDTH });
    const { state } = engine;
    const cell = spawn(engine);
    const lifeless = spawn(engine, { x: 1, y: 2 });
    const gone = spawn(engine, { x: 3, y: 2 });
    const replaced = spawn(engine, { x: 2, y: 1 });
    for (const guardian of [lifeless, gone, replaced]) {
      guards(engine, guardian, cell);
    }
    expect(guardOf(state, cell).guardians).toHaveLength(3);

    lifeless.life = 0;
    removeCell(state.board, gone);
    removeCell(state.board, replaced);
    spawn(engine, { x: replaced.x, y: replaced.y });

    expect(guardOf(state, cell)).toBe(NO_GUARD);
  });

  it("never lets a cell guard itself", () => {
    const engine = createTestEngine({ size: WIDTH });
    const cell = spawn(engine);
    guards(engine, cell, cell);

    expect(guardOf(engine.state, cell)).toBe(NO_GUARD);
  });
});
