import { describe, expect, it } from "vitest";
import type { ModifierOperation } from "@/shared/content/modifiers";
import { RED_TEAM_ID } from "@/shared/content/roster";
import type { CellSeed, CellState } from "../board/board";
import type { GameEngine } from "../engine";
import { createTestEngine, RED_PLAYER, spawnCells } from "../Testing/fixtures";
import { releaseCellModifiers } from "./effects";
import { addTileModifier } from "./modifiers";
import { isSilenced } from "./silence";

const WIDTH = 5;

function spawn(engine: GameEngine, cell: Partial<CellSeed> = {}): CellState {
  return spawnCells(engine, [{ x: 2, y: 2, ...cell }])[0]!;
}

/** `silencer` pose sa part de `silence` sur la case `(x, y)`, tant qu'il vit. */
function silences(
  engine: GameEngine,
  silencer: Readonly<CellState>,
  { x, y }: { x: number; y: number },
  value = 1,
  operation: ModifierOperation = "add",
): void {
  addTileModifier(
    engine.state.attributes,
    x,
    y,
    {
      key: "silencer",
      attribute: "silence",
      operation,
      value,
      sourceLifeId: silencer.lifeId,
      sourceEssenceId: silencer.essenceId,
      sourceX: silencer.x,
      sourceY: silencer.y,
    },
    { sourceLifeId: silencer.lifeId },
  );
}

describe("isSilenced", () => {
  it("leaves a cell its voice on a tile nothing silences", () => {
    const engine = createTestEngine({ size: WIDTH });
    const cell = spawn(engine);

    expect(isSilenced(engine.state, cell)).toBe(false);
  });

  it("silences the cell that stands on a silenced tile, and no other", () => {
    const engine = createTestEngine({ size: WIDTH });
    const cell = spawn(engine);
    const silencer = spawn(engine, { x: 1, y: 2 });
    silences(engine, silencer, cell);

    expect(isSilenced(engine.state, cell)).toBe(true);
    expect(isSilenced(engine.state, silencer)).toBe(false);
  });

  it("silences an ally of the silencer as well as an enemy", () => {
    const engine = createTestEngine({ size: WIDTH });
    const silencer = spawn(engine, { x: 2, y: 2 });
    const ally = spawn(engine, { x: 1, y: 2 });
    const enemy = spawn(engine, {
      x: 3,
      y: 2,
      playerId: RED_PLAYER,
      teamId: RED_TEAM_ID,
    });
    silences(engine, silencer, ally);
    silences(engine, silencer, enemy);

    expect(isSilenced(engine.state, ally)).toBe(true);
    expect(isSilenced(engine.state, enemy)).toBe(true);
  });

  it("is the silence of the place: whoever comes to stand there is silenced", () => {
    const engine = createTestEngine({ size: WIDTH });
    const silencer = spawn(engine, { x: 1, y: 2 });
    silences(engine, silencer, { x: 2, y: 2 });

    const latecomer = spawn(engine, { x: 2, y: 2 });

    expect(isSilenced(engine.state, latecomer)).toBe(true);
  });

  it("is not fooled by another attribute of the tile", () => {
    const engine = createTestEngine({ size: WIDTH });
    const cell = spawn(engine);
    const neighbour = spawn(engine, { x: 1, y: 2 });
    for (const attribute of ["guard", "degrees", "windStrength"] as const) {
      addTileModifier(engine.state.attributes, cell.x, cell.y, {
        key: "other",
        attribute,
        operation: "add",
        value: 0.5,
        sourceLifeId: neighbour.lifeId,
        sourceEssenceId: neighbour.essenceId,
        sourceX: neighbour.x,
        sourceY: neighbour.y,
      });
    }

    expect(isSilenced(engine.state, cell)).toBe(false);
  });

  it("holds as long as one silencer is left, and lifts with the last one", () => {
    const engine = createTestEngine({ size: WIDTH });
    const cell = spawn(engine);
    const first = spawn(engine, { x: 1, y: 2 });
    const second = spawn(engine, { x: 3, y: 2 });
    silences(engine, first, cell);
    silences(engine, second, cell);

    releaseCellModifiers(engine.state, first.lifeId);
    expect(isSilenced(engine.state, cell)).toBe(true);

    releaseCellModifiers(engine.state, second.lifeId);
    expect(isSilenced(engine.state, cell)).toBe(false);
  });

  it("lifts when a modifier takes away the silence another one placed", () => {
    const engine = createTestEngine({ size: WIDTH });
    const cell = spawn(engine);
    const silencer = spawn(engine, { x: 1, y: 2 });
    const breaker = spawn(engine, { x: 3, y: 2 });
    silences(engine, silencer, cell, 1);
    silences(engine, breaker, cell, -1);

    expect(isSilenced(engine.state, cell)).toBe(false);
  });

  it("silences nobody by taking silence away from a tile that had none", () => {
    const engine = createTestEngine({ size: WIDTH });
    const cell = spawn(engine);
    const breaker = spawn(engine, { x: 3, y: 2 });
    silences(engine, breaker, cell, -5);

    expect(isSilenced(engine.state, cell)).toBe(false);
  });
});
