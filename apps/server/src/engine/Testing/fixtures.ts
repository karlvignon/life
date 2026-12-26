import { expect } from "vitest";
import type { ErrorCode } from "@/shared/contracts/errors";
import type { CellBehaviorDefinition } from "@/shared/content/behaviors";
import { NO_GROWTH_CYCLES } from "@/shared/content/growth";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "@/shared/content/roster";
import {
  SIMULATION_TICK_MS,
  SIMULATION_TICK_RATE,
} from "@/shared/content/simulationSpeed";
import {
  cellAt,
  createCell,
  insertCell,
  type CellSeed,
  type CellState,
} from "../board/board";
import { GameEngine } from "../engine";
import type { MatchConfig } from "../rules";
import type { Command, StepResult } from "../types";

/** Joueurs des parties de test : un par équipe. */
export const BLUE_PLAYER = "p1";
export const RED_PLAYER = "p2";

export interface TestMatchOptions extends MatchConfig {
  /** Côté de la carte, carrée ; 7 par défaut. */
  readonly size?: number;
}

/**
 * Partie de test : petite carte, un cycle par pas, cellules adultes dès leur
 * naissance (sauf `gameData.growthCycles`), un joueur par équipe.
 */
export function createTestEngine(options: TestMatchOptions = {}): GameEngine {
  const { size = 7, ...config } = options;
  const engine = new GameEngine({
    simulation: {
      initialSpeed: SIMULATION_TICK_RATE,
      minSpeed: 0,
      maxSpeed: SIMULATION_TICK_RATE,
    },
    map: { gridWidth: size, gridHeight: size },
    ...config,
    gameData: { growthCycles: NO_GROWTH_CYCLES, ...config.gameData },
  });
  engine.addPlayer(BLUE_PLAYER, { teamId: BLUE_TEAM_ID });
  engine.addPlayer(RED_PLAYER, { teamId: RED_TEAM_ID });
  return engine;
}

/** Partie de test dont des cellules peuvent porter ces comportements. */
export function createTestEngineWith(
  extraBehaviors: ReadonlyArray<CellBehaviorDefinition>,
  options: TestMatchOptions = {},
): GameEngine {
  return createTestEngine({ ...options, extraBehaviors });
}

/**
 * Pose des cellules directement sur la carte, sans carte ni règle de semis :
 * essence `static` (aucune évolution), 100 de vie, à l'équipe bleue, sauf ce
 * que chaque cellule précise.
 */
export function spawnCells(
  engine: GameEngine,
  cells: ReadonlyArray<Partial<CellSeed> & { x: number; y: number }>,
): CellState[] {
  const { board, clock } = engine.state;
  return cells.map((cell) => {
    const created = createCell(
      board,
      {
        essenceId: "static",
        life: 100,
        maximumLife: 100,
        reproductionPoints: 10,
        playerId: BLUE_PLAYER,
        teamId: BLUE_TEAM_ID,
        rotationDegrees: 0,
        behaviors: [],
        origin: "card",
        ...cell,
      },
      clock.cycle,
    );
    insertCell(board, created);
    return created;
  });
}

/**
 * Encercle une case : une cellule sur chacune de ses voisines encore libres,
 * comme `spawnCells` les pose, à l'équipe bleue sauf ce que `cell` précise.
 */
export function surround(
  engine: GameEngine,
  x: number,
  y: number,
  cell: Partial<CellSeed> = {},
): CellState[] {
  const { board } = engine.state;
  const free: { x: number; y: number }[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const neighbor = { x: x + dx, y: y + dy };
      if (dx === 0 && dy === 0) continue;
      if (
        neighbor.x < 0 ||
        neighbor.y < 0 ||
        neighbor.x >= board.width ||
        neighbor.y >= board.height ||
        cellAt(board, neighbor.x, neighbor.y)
      ) {
        continue;
      }
      free.push(neighbor);
    }
  }
  return spawnCells(
    engine,
    free.map((neighbor) => ({ ...cell, ...neighbor })),
  );
}

/** Avance d'un pas ; avec la vitesse de test, chaque pas ouvre un cycle. */
export function stepOnce(
  engine: GameEngine,
  commands: ReadonlyArray<Command> = [],
): StepResult {
  return engine.step(SIMULATION_TICK_MS, commands);
}

/** Avance d'un pas sans laisser le temps passer : aucun cycle ne s'ouvre. */
export function stepWithoutCycle(
  engine: GameEngine,
  commands: ReadonlyArray<Command> = [],
): StepResult {
  return engine.step(0, commands);
}

/** Positions des cellules vivantes, `"x,y"`, triées par case. */
export function livingPositions(engine: GameEngine): string[] {
  const { board } = engine.state;
  return [...board.cells.keys()]
    .sort((left, right) => left - right)
    .map(
      (index) => `${index % board.width},${Math.floor(index / board.width)}`,
    );
}

/** Vie de la cellule de cette case, ou null si la case est vide. */
export function lifeAt(
  engine: GameEngine,
  x: number,
  y: number,
): number | null {
  return cellAt(engine.state.board, x, y)?.life ?? null;
}

/**
 * Remet une commande au moteur, hors de tout cycle, et renvoie le code de son
 * refus. Vérifie au passage qu'un refus n'a rien changé à l'état (R4) : seul
 * le compteur de pas a avancé.
 */
export function rejectionOf(engine: GameEngine, command: Command): ErrorCode {
  const before = structuredClone(engine.state);
  const { rejections, events } = stepWithoutCycle(engine, [command]);
  expect(rejections).toEqual([
    {
      playerId: command.playerId,
      commandId: command.commandId,
      code: expect.any(String),
    },
  ]);
  expect(events).toEqual([]);
  expect({ ...engine.state, tick: before.tick }).toEqual(before);
  return rejections[0]!.code;
}
