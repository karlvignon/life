import { describe, expect, it } from "vitest";
import { SPORE_POWER } from "@/shared/content/cards/CardPower";
import { CELL_ORIGINS } from "@/shared/content/cellOrigins";
import { createInitialCellState } from "@/shared/content/essenceDefinitions";
import { NO_GROWTH_CYCLES } from "@/shared/content/growth";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "@/shared/content/roster";
import {
  sporeDropOffsetsOf,
  SPORE_GERMINATING_ORIGINS,
  sporeGerminationNeighborsOf,
} from "@/shared/content/spores";
import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import type { CellBehaviorDefinition } from "@/shared/content/behaviors";
import { cellAt, dropSpore, indexOf, sporeAt } from "../board/board";
import { matchContent } from "../content";
import type { GameEngine } from "../engine";
import { inheritBehaviorInstances } from "../plants/evolution/inheritance";
import {
  BLUE_PLAYER,
  createTestEngine,
  createTestEngineWith,
  livingPositions,
  RED_PLAYER,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
} from "../Testing/fixtures";

const BLUE = { playerId: BLUE_PLAYER, teamId: BLUE_TEAM_ID };
const RED = { playerId: RED_PLAYER, teamId: RED_TEAM_ID };

/** Ce que porte une plante dotée du pouvoir Spore. */
const SPORED = [toBehaviorInstance(SPORE_POWER.behavior)];

/** Durée de pousse des parties où la chaîne se remonte cycle après cycle. */
const GROWTH_CYCLES = 2;
const GROWING = {
  gameData: { growthCycles: { ...NO_GROWTH_CYCLES, static: GROWTH_CYCLES } },
};

/** Origine d'une plante qui fait germer : celle des plantes de ces tests. */
const GERMINATING = SPORE_GERMINATING_ORIGINS[0]!;
/**
 * Vrai si la plante qui pousse sur un spore fait germer à son tour : une
 * ligne de spores se remonte alors d'elle-même.
 */
const CHAINS = SPORE_GERMINATING_ORIGINS.includes("spore");

/** Première case « à côté » d'une plante, d'après la règle de germination. */
const BESIDE = sporeGerminationNeighborsOf("square")[0]!;

/** Spores de la carte : `"x,y"` → équipe, triés par case. */
function spores(engine: GameEngine): Record<string, string> {
  const { board } = engine.state;
  return Object.fromEntries(
    [...board.spores.entries()]
      .sort(([left], [right]) => left - right)
      .map(([index, { teamId }]) => [
        `${index % board.width},${Math.floor(index / board.width)}`,
        teamId,
      ]),
  );
}

/** Pose des plantes dont l'arrivée à l'âge adulte fait germer. */
function plant(
  engine: GameEngine,
  cells: Parameters<typeof spawnCells>[1],
): ReturnType<typeof spawnCells> {
  return spawnCells(
    engine,
    cells.map((cell) => ({ origin: GERMINATING, ...cell })),
  );
}

function drop(
  engine: GameEngine,
  x: number,
  y: number,
  owner: typeof BLUE = BLUE,
): void {
  expect(dropSpore(engine.state.board, x, y, owner)).toBe(true);
}

/** Avance jusqu'au cycle où une cellule née maintenant devient adulte. */
function growUp(engine: GameEngine): void {
  for (let cycle = 0; cycle < GROWTH_CYCLES; cycle++) stepOnce(engine);
}

describe("sporeSystem", () => {
  it("grows the same plant on an allied spore beside a cell that comes of age", () => {
    const engine = createTestEngine();
    const [parent] = plant(engine, [
      { x: 3, y: 3, rotationDegrees: 90, life: 40 },
    ]);
    const tile = { x: 3 + BESIDE.x, y: 3 + BESIDE.y };
    drop(engine, tile.x, tile.y);

    const result = stepWithoutCycle(engine);

    const { board } = engine.state;
    const clone = cellAt(board, tile.x, tile.y)!;
    const initial = createInitialCellState(
      matchContent(engine.state).essences.get(parent!.essenceId),
    );
    expect(clone).toMatchObject({
      essenceId: parent!.essenceId,
      playerId: parent!.playerId,
      teamId: parent!.teamId,
      rotationDegrees: parent!.rotationDegrees,
      // Une plante neuve : elle ne reprend pas la vie de celle qui l'a semée.
      ...initial,
      bornAtCycle: engine.state.clock.cycle,
      // Ni son origine : elle vient du spore.
      origin: "spore",
    });
    expect(clone.lifeId).not.toBe(parent!.lifeId);
    // Le spore est consommé, et la projection en est prévenue.
    expect(spores(engine)).toEqual({});
    const index = indexOf(board, tile.x, tile.y);
    expect(result.touchedSpores).toEqual(new Set([index]));
    expect(result.touchedCells).toContain(index);
  });

  it("germinates every allied spore around the cell, and none further away", () => {
    const engine = createTestEngine({
      // Si la chaîne est ouverte, un clone sans pousse ferait germer à son
      // tour : celui-ci pousse.
      ...GROWING,
    });
    plant(engine, [{ x: 3, y: 3 }]);
    for (const { x, y } of sporeGerminationNeighborsOf("square")) {
      drop(engine, 3 + x, 3 + y);
    }
    // Hors de portée : la case d'après, dans le prolongement de la première.
    const far = { x: 3 + 2 * BESIDE.x, y: 3 + 2 * BESIDE.y };
    drop(engine, far.x, far.y);

    growUp(engine);

    expect(livingPositions(engine)).toHaveLength(
      1 + sporeGerminationNeighborsOf("square").length,
    );
    expect(spores(engine)).toEqual({ [`${far.x},${far.y}`]: BLUE_TEAM_ID });
  });

  it.each(
    [-1, 0, 1].flatMap((y) =>
      [-1, 0, 1].filter((x) => x !== 0 || y !== 0).map((x) => ({ x, y })),
    ),
  )(
    "germinates the spore at ($x, $y) only if that tile counts as beside",
    (offset) => {
      const engine = createTestEngine();
      plant(engine, [{ x: 3, y: 3 }]);
      const tile = { x: 3 + offset.x, y: 3 + offset.y };
      drop(engine, tile.x, tile.y);

      stepWithoutCycle(engine);

      const beside = sporeGerminationNeighborsOf("square").some(
        ({ x, y }) => x === offset.x && y === offset.y,
      );
      expect(cellAt(engine.state.board, tile.x, tile.y) !== undefined).toBe(
        beside,
      );
      expect(sporeAt(engine.state.board, tile.x, tile.y) === undefined).toBe(
        beside,
      );
    },
  );

  it("leaves the spore of another team alone", () => {
    const engine = createTestEngine();
    plant(engine, [{ x: 3, y: 3 }]);
    drop(engine, 4, 3, RED);

    // Le dépôt lui-même a marqué la case : ce pas-ci l'annonce.
    stepWithoutCycle(engine);
    const result = stepOnce(engine);

    expect(livingPositions(engine)).toEqual(["3,3"]);
    expect(spores(engine)).toEqual({ "4,3": RED_TEAM_ID });
    expect(result.touchedSpores).toEqual(new Set());
  });

  it("lets a cell of the spore's team use it, whoever of that team dropped it", () => {
    const engine = createTestEngine();
    plant(engine, [{ x: 3, y: 3, ...RED }]);
    drop(engine, 4, 3, RED);

    stepWithoutCycle(engine);

    expect(cellAt(engine.state.board, 4, 3)).toMatchObject(RED);
  });

  it("only acts when a cell becomes adult: a spore beside an adult stays", () => {
    const engine = createTestEngine();
    plant(engine, [{ x: 3, y: 3 }]);
    stepWithoutCycle(engine);

    drop(engine, 4, 3);
    stepWithoutCycle(engine);
    stepOnce(engine);
    stepOnce(engine);

    expect(livingPositions(engine)).toEqual(["3,3"]);
    expect(spores(engine)).toEqual({ "4,3": BLUE_TEAM_ID });
  });

  it("waits for a growing cell to reach its adult size", () => {
    const engine = createTestEngine(GROWING);
    plant(engine, [{ x: 1, y: 3 }]);
    drop(engine, 2, 3);

    for (let cycle = 1; cycle < GROWTH_CYCLES; cycle++) {
      stepOnce(engine);
      expect(livingPositions(engine)).toEqual(["1,3"]);
    }
    stepOnce(engine);

    expect(livingPositions(engine)).toEqual(["1,3", "2,3"]);
  });

  it.each(CELL_ORIGINS)(
    "lets a plant born of '%s' germinate only if that origin is allowed",
    (origin) => {
      const engine = createTestEngine();
      spawnCells(engine, [{ x: 3, y: 3, origin }]);
      drop(engine, 4, 3);

      stepWithoutCycle(engine);

      const allowed = SPORE_GERMINATING_ORIGINS.includes(origin);
      expect(livingPositions(engine)).toEqual(
        allowed ? ["3,3", "4,3"] : ["3,3"],
      );
      expect(spores(engine)).toEqual(allowed ? {} : { "4,3": BLUE_TEAM_ID });
    },
  );

  it("lets no plant of another origin germinate, even once it has grown up", () => {
    const engine = createTestEngine(GROWING);
    const [rejected] = CELL_ORIGINS.filter(
      (origin) => !SPORE_GERMINATING_ORIGINS.includes(origin),
    );
    // Toutes les origines admises : rien à refuser sous ce réglage.
    if (rejected === undefined) return;
    spawnCells(engine, [{ x: 3, y: 3, origin: rejected }]);
    drop(engine, 4, 3);

    growUp(engine);
    growUp(engine);

    expect(livingPositions(engine)).toEqual(["3,3"]);
    expect(spores(engine)).toEqual({ "4,3": BLUE_TEAM_ID });
  });

  it("goes up a line of spores only as far as the plants grown on them germinate", () => {
    const engine = createTestEngine(GROWING);
    plant(engine, [{ x: 1, y: 3 }]);
    const line = [2, 3, 4];
    for (const x of line) drop(engine, x, 3);

    const grown = ["1,3"];
    for (const [rank, x] of line.entries()) {
      growUp(engine);
      // Le premier spore germe à côté de la plante posée. Les suivants
      // attendent que le clone soit adulte, et qu'il ait le droit de semer.
      if (rank === 0 || CHAINS) grown.push(`${x},3`);
      expect(livingPositions(engine)).toEqual(grown);
    }
    expect(Object.keys(spores(engine))).toEqual(
      CHAINS ? [] : line.slice(1).map((x) => `${x},3`),
    );
  });

  it("goes up the line in one step for a family that does not grow, under the same rule", () => {
    const engine = createTestEngine();
    plant(engine, [{ x: 1, y: 3 }]);
    const line = [2, 3, 4];
    for (const x of line) drop(engine, x, 3);

    stepWithoutCycle(engine);

    const reached = CHAINS ? line : line.slice(0, 1);
    expect(livingPositions(engine)).toEqual(
      [1, ...reached].map((x) => `${x},3`),
    );
    expect(Object.keys(spores(engine))).toEqual(
      line.slice(reached.length).map((x) => `${x},3`),
    );
  });

  it("hands the clone its parent's behaviors the way a birth does", () => {
    const lasting: CellBehaviorDefinition = {
      id: "test-lasting",
      kind: "cell.passive",
      inheritableScore: 2,
    };
    const fleeting: CellBehaviorDefinition = {
      id: "test-fleeting",
      kind: "cell.passive",
      inheritableScore: 0,
    };
    const engine = createTestEngineWith([lasting, fleeting]);
    const behaviors = [lasting, fleeting, SPORE_POWER.behavior].map(
      toBehaviorInstance,
    );
    plant(engine, [{ x: 3, y: 3, behaviors }]);
    drop(engine, 4, 3);

    stepWithoutCycle(engine);

    const expected = inheritBehaviorInstances(
      behaviors,
      matchContent(engine.state).behaviors,
    );
    expect(cellAt(engine.state.board, 4, 3)!.behaviors).toEqual(expected);
    // La règle d'héritage a bien trié : ce qui ne se transmet pas est resté.
    expect(expected.map(({ behaviorId }) => behaviorId)).toContain(lasting.id);
    expect(expected.map(({ behaviorId }) => behaviorId)).not.toContain(
      fleeting.id,
    );
  });

  it("does not let a cell condemned this cycle germinate anything", () => {
    const engine = createTestEngine(GROWING);
    plant(engine, [{ x: 3, y: 3 }]);
    drop(engine, 4, 3);
    for (let cycle = 1; cycle < GROWTH_CYCLES; cycle++) stepOnce(engine);

    const { board, plants } = engine.state;
    plants.condemned.add(indexOf(board, 3, 3));
    stepOnce(engine);

    expect(livingPositions(engine)).toEqual([]);
    expect(spores(engine)).toEqual({ "4,3": BLUE_TEAM_ID });
  });

  it("gives the spore to the first cell born when two come of age beside it", () => {
    const engine = createTestEngine();
    plant(engine, [
      { x: 2, y: 3, rotationDegrees: 180 },
      { x: 4, y: 3, rotationDegrees: 270 },
    ]);
    drop(engine, 3, 3);

    stepWithoutCycle(engine);

    expect(cellAt(engine.state.board, 3, 3)!.rotationDegrees).toBe(180);
  });

  it("lets a spore dropped during a step act from the next one only", () => {
    const engine = createTestEngine({
      size: 2 * sporeDropOffsetsOf("square").length,
    });
    // La mourante vise la case entre elle et la plante qui naît.
    const [toward] = sporeDropOffsetsOf("square");
    const dying = { x: 6, y: 6 };
    const tile = { x: dying.x + toward!.x, y: dying.y + toward!.y };
    const newcomer = { x: tile.x + toward!.x, y: tile.y + toward!.y };
    plant(engine, [{ ...dying, behaviors: SPORED }]);
    stepWithoutCycle(engine);

    // Elle naît adulte le pas même où le spore tombe à côté d'elle.
    plant(engine, [newcomer]);
    engine.state.plants.condemned.add(
      indexOf(engine.state.board, dying.x, dying.y),
    );
    stepOnce(engine);
    stepOnce(engine);

    expect(sporeAt(engine.state.board, tile.x, tile.y)).toEqual(BLUE);
    expect(cellAt(engine.state.board, tile.x, tile.y)).toBeUndefined();
  });
});
