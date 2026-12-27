import { describe, expect, it } from "vitest";
import { birthShapeForm } from "@/shared/content/birthShapes";
import { CARD_DEFINITIONS } from "@/shared/content/cards/Card.catalog";
import { isCardPlayableOn } from "@/shared/content/cards/CardPatterns";
import { POISON_DAMAGE, POISON_POWER } from "@/shared/content/cards/CardPower";
import { PlayCardDto } from "@/shared/contracts/messages/playCard.message";
import type { CellOffset } from "@/shared/content/map/grid";
import { GRID_KINDS, gridShapeOf } from "@/shared/content/map/mapGrid";
import { BLUE_TEAM_ID } from "@/shared/content/roster";
import { cellAt, gridOf } from "./board/board";
import { matchContent } from "./content";
import type { GameEngine } from "./engine";
import {
  BLUE_PLAYER,
  createTestEngine,
  lifeAt,
  rejectionOf,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
  type TestMatchOptions,
} from "./Testing/fixtures";
import type { Command } from "./types";

/**
 * Une partie sur une carte à cases hexagonales : le même moteur, la grille
 * et le contenu de cette forme. Ces tests jouent le jeu réel, sans carte ni
 * barème de test.
 */

type PlayCard = Extract<Command, { type: "playCard" }>;

const SPAWN = "fixture:spawn";
const MUSHROOM = "mushroom:cell";
const CENTER = { x: 4, y: 4 };

function hexEngine(options: TestMatchOptions = {}): GameEngine {
  return createTestEngine({
    size: 9,
    initialHand: [SPAWN, MUSHROOM],
    ...options,
    map: { gridKind: "hex" },
  });
}

function play(overrides: Partial<PlayCard> = {}): PlayCard {
  return {
    type: "playCard",
    playerId: BLUE_PLAYER,
    commandId: "c1",
    cardId: MUSHROOM,
    x: CENTER.x,
    y: CENTER.y,
    rotation: 0,
    ...overrides,
  };
}

/** Les cases atteintes depuis le centre par ces décalages. */
function around(engine: GameEngine, offsets: ReadonlyArray<CellOffset>) {
  const grid = gridOf(engine.state.board);
  return offsets.map((offset) => grid.translate(CENTER, offset));
}

describe("a match on a map of hexagonal cells", () => {
  it("builds its board and its content for hexagons", () => {
    const { state } = hexEngine();

    expect(state.board.kind).toBe("hex");
    expect(gridOf(state.board).neighborOffsets).toHaveLength(6);
    expect(matchContent(state).gridKind).toBe("hex");
    // Un contenu par état : une partie carrée garde le sien.
    expect(matchContent(createTestEngine().state).gridKind).toBe("square");
  });

  it("carries every orientation of every grid in the play message", () => {
    for (const gridKind of GRID_KINDS) {
      for (const rotation of gridShapeOf(gridKind).rotations) {
        expect(
          PlayCardDto.safeParse({ ...play(), rotation }).success,
          `${gridKind} ${rotation}`,
        ).toBe(true);
      }
    }
    expect(PlayCardDto.safeParse({ ...play(), rotation: 45 }).success).toBe(
      false,
    );
  });

  it("plays a card turned by a sixth of a turn, and refuses a quarter turn", () => {
    const engine = hexEngine();
    // La Spawn pose sa Fixture au milieu de son motif : la portée s'ouvre.
    expect(
      stepWithoutCycle(engine, [
        play({ commandId: "spawn", cardId: SPAWN, x: 3, y: 3 }),
      ]).rejections,
    ).toEqual([]);
    const fixture = [...engine.state.board.cells.values()][0]!;
    const [target] = around(engine, [{ x: 1, y: 0 }]).map((cell) => ({
      x: cell.x - CENTER.x + fixture.x,
      y: cell.y - CENTER.y + fixture.y,
    }));

    expect(rejectionOf(engine, play({ ...target, rotation: 90 }))).toBe(
      "ROTATION_INVALID",
    );
    expect(
      stepWithoutCycle(engine, [play({ ...target, rotation: 60 })]).rejections,
    ).toEqual([]);
    expect(cellAt(engine.state.board, target!.x, target!.y)).toMatchObject({
      essenceId: "mushroom",
      rotationDegrees: 60,
    });
  });

  it("refuses a sixth of a turn on a map of square cells", () => {
    const engine = createTestEngine({
      size: 9,
      initialHand: [SPAWN, MUSHROOM],
    });
    stepWithoutCycle(engine, [
      play({ commandId: "spawn", cardId: SPAWN, x: 3, y: 3 }),
    ]);

    expect(rejectionOf(engine, play({ x: 5, y: 4, rotation: 60 }))).toBe(
      "ROTATION_INVALID",
    );
  });

  it("gives birth inside the triangle of the hexagonal birth shape", () => {
    const shape = matchContent(hexEngine().state).balance.getBirthShape(
      "mushroom",
    )!;
    const { offsets } = birthShapeForm(shape, "hex");
    const mushroom = { essenceId: "mushroom" };

    const complete = hexEngine();
    spawnCells(
      complete,
      around(complete, offsets).map((cell) => ({ ...cell, ...mushroom })),
    );
    stepOnce(complete);
    expect(cellAt(complete.state.board, CENTER.x, CENTER.y)).toMatchObject({
      essenceId: "mushroom",
      origin: "evolution",
      teamId: BLUE_TEAM_ID,
    });

    // Il manque un parent : rien ne naît.
    const partial = hexEngine();
    spawnCells(
      partial,
      around(partial, offsets.slice(1)).map((cell) => ({
        ...cell,
        ...mushroom,
      })),
    );
    stepOnce(partial);
    expect(cellAt(partial.state.board, CENTER.x, CENTER.y)).toBeUndefined();
  });

  it("does not give birth on the square shape of the same name", () => {
    const engine = hexEngine();
    const shape = matchContent(engine.state).balance.getBirthShape("mushroom")!;
    // Les parents là où une carte carrée les attend, lus en colonnes et lignes.
    spawnCells(
      engine,
      birthShapeForm(shape, "square").offsets.map(({ x, y }) => ({
        x: CENTER.x + x,
        y: CENTER.y + y,
        essenceId: "mushroom",
      })),
    );

    stepOnce(engine);

    expect(cellAt(engine.state.board, CENTER.x, CENTER.y)).toBeUndefined();
  });

  it("poisons the six neighbours, not the cells a square would add", () => {
    const engine = hexEngine();
    const grid = gridOf(engine.state.board);
    spawnCells(engine, [
      {
        ...CENTER,
        behaviors: [
          { behaviorId: POISON_POWER.behavior.id, inheritanceRemaining: -1 },
        ],
      },
    ]);
    const neighbors = around(engine, grid.neighborOffsets);
    // Toutes les cases qui entourent le centre en colonnes et lignes.
    const block: CellOffset[] = [];
    for (let y = CENTER.y - 1; y <= CENTER.y + 1; y++) {
      for (let x = CENTER.x - 1; x <= CENTER.x + 1; x++) {
        if (x !== CENTER.x || y !== CENTER.y) block.push({ x, y });
      }
    }
    const isNeighbor = ({ x, y }: CellOffset) =>
      neighbors.some((cell) => cell.x === x && cell.y === y);
    const outsiders = block.filter((cell) => !isNeighbor(cell));
    expect(neighbors).toHaveLength(6);
    expect(outsiders).toHaveLength(2);
    spawnCells(engine, [...neighbors, ...outsiders]);
    const full = lifeAt(engine, outsiders[0]!.x, outsiders[0]!.y)!;

    stepOnce(engine);

    for (const { x, y } of neighbors) {
      expect(lifeAt(engine, x, y)).toBe(full - POISON_DAMAGE);
    }
    for (const { x, y } of outsiders) {
      expect(lifeAt(engine, x, y)).toBe(full);
    }
  });

  it("leaves out of a hand the cards that have no hexagonal pattern", () => {
    // Le jeu a encore de telles cartes ; ce test tombe le jour où toutes ont
    // leur motif hexagonal.
    const squareOnly = CARD_DEFINITIONS.find(
      (definition) => !isCardPlayableOn(definition, "hex"),
    )!.id;
    const hand = [MUSHROOM, squareOnly];

    const hex = hexEngine();
    hex.addPlayer("guest", { teamId: BLUE_TEAM_ID, hand });
    expect(hex.state.players.get("guest")!.hand).toEqual([MUSHROOM]);
    expect(matchContent(hex.state).cards.getCard(squareOnly)).toBeUndefined();

    const square = createTestEngine();
    square.addPlayer("guest", { teamId: BLUE_TEAM_ID, hand });
    expect(square.state.players.get("guest")!.hand).toEqual(hand);
  });
});
