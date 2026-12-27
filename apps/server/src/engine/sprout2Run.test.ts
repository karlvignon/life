import { describe, expect, it } from "vitest";
import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import type { BehaviorInstance } from "@/shared/content/behaviors";
import { SPROUT_2_RUNNER } from "@/shared/content/cards/EssenceBehaviors";
import { MUSHROOM_SPROUT_2_CARD } from "@/shared/content/cards/Mushroom/mushroom-sprout-2.card";
import { MUSHROOM_SPROUT_2_ESSENCE_ID } from "@/shared/content/essences";
import {
  scaleOffset,
  type CellOffset,
  type GridKind,
} from "@/shared/content/map/grid";
import { GRID_KINDS } from "@/shared/content/map/mapGrid";
import { RED_TEAM_ID } from "@/shared/content/roster";
import { cellAt, gridOf, indexOf, removeCell } from "./board/board";
import { matchContent } from "./content";
import type { GameEngine } from "./engine";
import {
  BLUE_PLAYER,
  RED_PLAYER,
  createTestEngine,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
} from "./Testing/fixtures";

/**
 * Le Sprout 2 sur chaque type de grille : une tête qui court vers le
 * waypoint de son joueur, une case tous les `bufferCycles` cycles, le
 * dépasse, contourne ce qui la gêne, et ne s'arrête qu'à court de
 * reproductibilité.
 *
 * Les valeurs d'équilibrage (rythme, reproductibilité, coût) sont lues dans
 * le contenu : ces tests tiennent sous d'autres réglages.
 */

const SPAWN = "fixture:spawn";
const SPROUT_2 = MUSHROOM_SPROUT_2_ESSENCE_ID;
const BUFFER = SPROUT_2_RUNNER.bufferCycles;
/** Assez grande pour qu'une course entière tienne loin des bords. */
const SIZE = 41;
const START: CellOffset = { x: 20, y: 20 };
/** Où le waypoint est posé, depuis le départ : ni sur un axe, ni tout près. */
const TOWARD: CellOffset = { x: 3, y: 1 };

const key = ({ x, y }: CellOffset) => `${x},${y}`;

function setup(gridKind: GridKind) {
  const engine = createTestEngine({ size: SIZE, map: { gridKind } });
  const { board } = engine.state;
  const grid = gridOf(board);
  const essence = matchContent(engine.state).essences.get(SPROUT_2);
  /** Naissances qu'une course peut payer : chacune coûte, de tête en tête. */
  const births = Math.floor(
    essence.initialState.reproductionPoints / essence.reproductionCost,
  );
  const head = (
    at: CellOffset,
    cell: { playerId?: string; teamId?: string } = {},
  ) =>
    spawnCells(engine, [
      {
        ...at,
        essenceId: SPROUT_2,
        reproductionPoints: essence.initialState.reproductionPoints,
        behaviors: [toBehaviorInstance(SPROUT_2_RUNNER)],
        ...cell,
      },
    ])[0]!;
  /** Une cellule de Sprout 2 qui a déjà passé la main : elle ne fait rien. */
  const trail = (at: CellOffset) =>
    spawnCells(engine, [
      {
        ...at,
        essenceId: SPROUT_2,
        behaviors: [
          {
            behaviorId: SPROUT_2_RUNNER.id,
            inheritanceRemaining: SPROUT_2_RUNNER.inheritableScore,
          },
        ],
      },
    ])[0]!;
  const waypoint = (position: CellOffset | null, playerId = BLUE_PLAYER) =>
    expect(
      stepWithoutCycle(engine, [
        { type: "setWaypoint", playerId, commandId: "w", position },
      ]).rejections,
    ).toEqual([]);
  const sprouts = () =>
    [...board.cells.values()].filter(({ essenceId }) => essenceId === SPROUT_2);
  const positions = () => sprouts().map(key).sort();
  const isHead = ({
    behaviors,
  }: {
    behaviors: ReadonlyArray<BehaviorInstance>;
  }) => behaviors.some(({ state }) => state?.kind === "runner");
  const heads = () => sprouts().filter(isHead).map(key);
  /** Laisse passer le temps d'une naissance : `BUFFER` cycles. */
  const period = (count = 1) => {
    for (let cycle = 0; cycle < count * BUFFER; cycle++) stepOnce(engine);
  };
  /** La droite qui part de `from` dans la direction de `offset`, sur `laps` fois sa longueur. */
  const lineFrom = (from: CellOffset, offset: CellOffset, laps = 1) =>
    grid
      .straightLine(scaleOffset(offset, laps))
      .map((step) => grid.translate(from, step));
  return {
    engine,
    board,
    grid,
    births,
    head,
    trail,
    waypoint,
    sprouts,
    positions,
    heads,
    period,
    lineFrom,
  };
}

/** Cellules `static` de l'équipe bleue : un obstacle, pas une alliée de course. */
function block(engine: GameEngine, cells: ReadonlyArray<CellOffset>) {
  return spawnCells(engine, [...cells]);
}

describe.each(GRID_KINDS)("a Sprout 2 on a map of %s cells", (gridKind) => {
  it("does nothing until its player has placed a waypoint", () => {
    const { head, period, positions } = setup(gridKind);
    head(START);

    period(3);

    expect(positions()).toEqual([key(START)]);
  });

  it("waits its buffer, then gives birth to one cell every buffer, along the straight path to its waypoint", () => {
    const { engine, grid, head, waypoint, positions } = setup(gridKind);
    head(START);
    const target = grid.translate(START, TOWARD);
    waypoint(target);
    const path = grid.findStraightPath(START, target);
    expect(path.length).toBeGreaterThan(2);

    for (let cycle = 1; cycle <= (path.length - 1) * BUFFER; cycle++) {
      stepOnce(engine);
      // Une naissance tous les BUFFER cycles, jamais entre deux.
      const born = Math.floor(cycle / BUFFER);
      expect(positions()).toEqual(
        path
          .slice(0, born + 1)
          .map(key)
          .sort(),
      );
    }
    expect(cellAt(engine.state.board, target.x, target.y)).toMatchObject({
      essenceId: SPROUT_2,
      playerId: BLUE_PLAYER,
      origin: "evolution",
    });
  });

  it("has a single head, its last born: the cells behind it have passed the baton", () => {
    const { grid, head, waypoint, period, heads } = setup(gridKind);
    head(START);
    const target = grid.translate(START, TOWARD);
    waypoint(target);
    const path = grid.findStraightPath(START, target);
    expect(heads()).toEqual([key(START)]);

    for (const cell of path.slice(1)) {
      period();
      expect(heads()).toEqual([key(cell)]);
    }
  });

  it("reports both ends of a birth as changed: the newborn head, and the parent that passed the baton", () => {
    const { engine, board, grid, head, waypoint } = setup(gridKind);
    const asHead = head(START).behaviors;
    const target = grid.translate(START, TOWARD);
    waypoint(target);
    const next = grid.findStraightPath(START, target)[1]!;

    let result = stepOnce(engine);
    for (let cycle = 1; cycle < BUFFER; cycle++) result = stepOnce(engine);

    expect(result.touchedCells).toContain(indexOf(board, START.x, START.y));
    expect(result.touchedCells).toContain(indexOf(board, next.x, next.y));
    // La liste du parent a été remplacée, pas retouchée.
    expect(cellAt(board, START.x, START.y)!.behaviors).not.toBe(asHead);
    expect(asHead.some(({ state }) => state?.kind === "runner")).toBe(true);
  });

  it("has no notion of arriving: it passes its waypoint and carries straight on", () => {
    const { grid, head, waypoint, period, positions, lineFrom } =
      setup(gridKind);
    head(START);
    waypoint(grid.translate(START, TOWARD));
    // Deux fois la distance du waypoint : la même droite, prolongée.
    const line = lineFrom(START, TOWARD, 2);

    period(line.length - 1);

    expect(positions()).toEqual(line.map(key).sort());
  });

  it("only stops once its reproduction points are spent", () => {
    const { grid, births, head, waypoint, period, positions, lineFrom } =
      setup(gridKind);
    head(START);
    waypoint(grid.translate(START, TOWARD));
    const laps = Math.ceil(births / grid.stepLength(TOWARD)) + 1;
    const line = lineFrom(START, TOWARD, laps).slice(0, births + 1);
    expect(line).toHaveLength(births + 1);

    period(births + 3);

    expect(positions()).toEqual(line.map(key).sort());
  });

  it("turns its head only when the waypoint moves: nothing sprouts from the cells behind", () => {
    const { grid, head, waypoint, period, positions, heads } = setup(gridKind);
    head(START);
    const first = grid.translate(START, scaleOffset(TOWARD, 3));
    waypoint(first);
    const before = grid.findStraightPath(START, first).slice(0, 3);
    period(2);
    expect(positions()).toEqual(before.map(key).sort());
    const corner = before[2]!;

    // Sur le côté de sa course : un cran de tour depuis son cap.
    const moved = grid.translate(
      corner,
      scaleOffset(grid.rotateOffset(TOWARD, grid.rotations[1]!), 2),
    );
    waypoint(moved);
    const after = grid.findStraightPath(corner, moved).slice(1, 4);

    for (const [rank, cell] of after.entries()) {
      period();
      expect(positions()).toEqual(
        [...before, ...after.slice(0, rank + 1)].map(key).sort(),
      );
      expect(heads()).toEqual([key(cell)]);
    }
  });

  it("keeps its course when the waypoint is removed", () => {
    const { grid, head, waypoint, period, positions, lineFrom } =
      setup(gridKind);
    head(START);
    waypoint(grid.translate(START, TOWARD));
    period();
    waypoint(null);
    const line = lineFrom(START, TOWARD, 2);

    period(line.length - 2);

    expect(positions()).toEqual(line.map(key).sort());
  });

  it("takes a waypoint placed under its head for reached, and keeps its course", () => {
    const { grid, head, waypoint, period, positions, heads, lineFrom } =
      setup(gridKind);
    head(START);
    waypoint(grid.translate(START, TOWARD));
    const line = lineFrom(START, TOWARD, 2);
    period(2);
    expect(heads()).toEqual([key(line[2]!)]);

    waypoint(line[2]!);
    period(line.length - 3);

    expect(positions()).toEqual(line.map(key).sort());
  });

  it("waits on its own waypoint when it has no course yet: there is no direction to take", () => {
    const { grid, head, waypoint, period, positions } = setup(gridKind);
    head(START);
    waypoint(START);
    period(3);
    expect(positions()).toEqual([key(START)]);

    // Déplacé d'une case : elle part aussitôt, elle a eu le temps d'attendre.
    const beside = grid.translate(START, grid.adjacentOffsets[0]!);
    waypoint(beside);
    period();
    expect(positions()).toEqual([START, beside].map(key).sort());
  });

  it("goes round what stands on its line by the shortest way, then takes its line again", () => {
    const {
      engine,
      board,
      grid,
      head,
      waypoint,
      period,
      sprouts,
      heads,
      lineFrom,
    } = setup(gridKind);
    head(START);
    // Droit devant, le long d'un axe de la grille : un mur en travers ne se
    // passe pas par un coin.
    const { rotations } = grid;
    const forward = grid.adjacentOffsets[0]!;
    waypoint(grid.translate(START, scaleOffset(forward, 2)));
    const line = lineFrom(START, forward, 8);
    // Le mur : la case de rang 3 de la droite, et une case de chaque côté.
    const wall = block(engine, [
      line[3]!,
      grid.translate(line[3]!, grid.rotateOffset(forward, rotations[1]!)),
      grid.translate(
        line[3]!,
        grid.rotateOffset(forward, rotations[rotations.length - 1]!),
      ),
    ]);
    const blocked = new Set(wall.map(({ x, y }) => indexOf(board, x, y)));
    const detour = grid.findContourningPath(line[2]!, line[4]!, (index) =>
      blocked.has(index),
    );
    // Le contourner coûte plus que les deux pas de la droite.
    expect(detour.length - 1).toBeGreaterThan(2);

    period(2);
    expect(heads()).toEqual([key(line[2]!)]);
    let previous = line[2]!;
    for (let step = 1; step < detour.length; step++) {
      period();
      const [current] = sprouts().filter((cell) => heads().includes(key(cell)));
      // Chaque naissance est à côté de la tête qui l'a faite : la course ne
      // saute pas l'obstacle, et ne s'élargit pas.
      expect(grid.stepLength(grid.offsetBetween(previous, current!))).toBe(1);
      expect(sprouts()).toHaveLength(3 + step);
      previous = current!;
    }
    // Par le plus court : elle a rejoint sa droite, au-delà du mur.
    expect(heads()).toEqual([key(line[4]!)]);

    period(2);
    expect(heads()).toEqual([key(line[6]!)]);
    for (const cell of wall) {
      expect(cellAt(board, cell.x, cell.y)).toBe(cell);
    }
  });

  it("runs through cells of its own kind instead of going round them", () => {
    const { grid, head, trail, waypoint, period, positions, heads, lineFrom } =
      setup(gridKind);
    head(START);
    waypoint(grid.translate(START, scaleOffset(TOWARD, 2)));
    const line = lineFrom(START, TOWARD, 2);
    // Une autre course a déjà laissé ces cases sur sa droite.
    trail(line[2]!);
    trail(line[3]!);

    period();
    expect(heads()).toEqual([key(line[1]!)]);
    // La case suivante de sa droite est prise par les siennes : elle naît
    // de l'autre côté.
    period();
    expect(heads()).toEqual([key(line[4]!)]);
    expect(positions()).toEqual(line.slice(0, 5).map(key).sort());
  });

  it("waits when it is walled in, and leaves as soon as a way opens", () => {
    const { engine, board, grid, head, waypoint, period, positions } =
      setup(gridKind);
    head(START);
    const target = grid.translate(START, TOWARD);
    waypoint(target);
    const around = block(
      engine,
      grid.adjacentOffsets.map((offset) => grid.translate(START, offset)),
    );

    period(3);
    expect(positions()).toEqual([key(START)]);

    const first = grid.findStraightPath(START, target)[1]!;
    const opened = around.find(({ x, y }) => x === first.x && y === first.y)!;
    expect(removeCell(board, opened)).toBe(true);
    stepOnce(engine);
    expect(positions()).toEqual([START, first].map(key).sort());
  });

  it("follows the waypoint of its own player, and no one else's", () => {
    const { grid, head, waypoint, period, positions } = setup(gridKind);
    head(START);
    const red = { x: 5, y: 5 };
    head(red, { playerId: RED_PLAYER, teamId: RED_TEAM_ID });

    // Le rouge vise : seule sa pousse part.
    const redTarget = grid.translate(red, TOWARD);
    waypoint(redTarget, RED_PLAYER);
    period();
    expect(positions()).toEqual(
      [START, red, grid.findStraightPath(red, redTarget)[1]!].map(key).sort(),
    );
  });

  it("runs a line per head, each from where it stands", () => {
    const { grid, head, waypoint, period, positions } = setup(gridKind);
    const other = { x: 8, y: 30 };
    head(START);
    head(other);
    const target = { x: 30, y: 8 };
    waypoint(target);

    period(2);

    expect(positions()).toEqual(
      [
        ...grid.findStraightPath(START, target).slice(0, 3),
        ...grid.findStraightPath(other, target).slice(0, 3),
      ]
        .map(key)
        .sort(),
    );
  });

  it("stops at the edge of the map", () => {
    const { grid, head, waypoint, period, positions } = setup(gridKind);
    const start = { x: 2, y: 20 };
    head(start);
    // Plein ouest : deux cases, puis le bord.
    const west = grid.offsetBetween(start, { x: 1, y: 20 });
    waypoint({ x: 1, y: 20 });

    period(5);

    expect(positions()).toEqual(
      [start, { x: 1, y: 20 }, { x: 0, y: 20 }].map(key).sort(),
    );
    const beyond = grid.translate({ x: 0, y: 20 }, west);
    expect(grid.contains(beyond.x, beyond.y)).toBe(false);
  });

  it("runs from the real card, played beside the spawn of its player", () => {
    const engine = createTestEngine({
      size: SIZE,
      initialHand: [SPAWN, MUSHROOM_SPROUT_2_CARD.id],
      map: { gridKind },
      cardRules: { staminaCostsDisabled: true },
    });
    const { board } = engine.state;
    const grid = gridOf(board);
    const play = (cardId: string, at: CellOffset) =>
      expect(
        stepWithoutCycle(engine, [
          {
            type: "playCard",
            playerId: BLUE_PLAYER,
            commandId: cardId,
            cardId,
            ...at,
          },
        ]).rejections,
      ).toEqual([]);
    play(SPAWN, START);
    const seed = grid.translate(START, grid.adjacentOffsets[0]!);
    play(MUSHROOM_SPROUT_2_CARD.id, seed);
    const target = grid.translate(
      seed,
      scaleOffset(grid.adjacentOffsets[0]!, 4),
    );
    stepWithoutCycle(engine, [
      {
        type: "setWaypoint",
        playerId: BLUE_PLAYER,
        commandId: "w",
        position: target,
      },
    ]);

    for (let cycle = 0; cycle < 4 * BUFFER; cycle++) stepOnce(engine);

    for (const cell of grid.findStraightPath(seed, target)) {
      expect(cellAt(board, cell.x, cell.y)).toMatchObject({
        essenceId: SPROUT_2,
      });
    }
  });
});
