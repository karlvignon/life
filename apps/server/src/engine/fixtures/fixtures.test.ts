import { describe, expect, it } from "vitest";
import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import { FIXTURE_SPAWN_CARD } from "@/shared/content/cards/Fixture/spawn.card";
import { STARTING_SEED_RANGE_VALUE } from "@/shared/content/cards/SeedRange";
import { resolveDamage } from "@/shared/content/effects";
import {
  SACRED_TREE_ESSENCE_ID,
  SACRED_TREE_FIXTURE,
  SPAWN_FIXTURE,
} from "@/shared/content/fixtures";
import type { MatchLayout } from "@/shared/content/matchLayout";
import { NEUTRAL_PLAYER_ID } from "@/shared/content/players";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "@/shared/content/roster";
import { NEUTRAL_TEAM_ID } from "@/shared/content/teams";
import { currentAttribute } from "../attributes/current";
import { applyHit } from "../attributes/writes";
import { cellAt, indexOf } from "../board/board";
import { seedCoverage } from "../cards/seeding";
import { matchContent } from "../content";
import {
  BLUE_PLAYER,
  createTestEngine,
  RED_PLAYER,
  spawnCells,
  stepOnce,
} from "../Testing/fixtures";

const LAYOUT: MatchLayout = {
  spawns: [
    { playerId: BLUE_PLAYER, x: 1, y: 1 },
    { playerId: RED_PLAYER, x: 5, y: 5 },
  ],
  sacredTrees: [
    { x: 3, y: 3 },
    { x: 5, y: 1 },
  ],
};

/** Une disposition d'un seul pickup, sur cette case. */
const pickupAt = (x: number, y: number): MatchLayout["pickups"] => ({
  sites: [{ x, y, kind: "stepOn" }],
  seed: 1,
});

describe("placeFixtures", () => {
  it("gives each player a spawn of their own, which opens their seed range", () => {
    const engine = createTestEngine();
    const { state } = engine;

    engine.placeFixtures(LAYOUT);

    const blue = cellAt(state.board, 1, 1)!;
    const red = cellAt(state.board, 5, 5)!;
    expect(blue).toMatchObject({
      essenceId: SPAWN_FIXTURE.essenceId,
      playerId: BLUE_PLAYER,
      teamId: BLUE_TEAM_ID,
    });
    expect(red).toMatchObject({ playerId: RED_PLAYER, teamId: RED_TEAM_ID });
    // La même cellule que celle de la carte Spawn.
    expect(blue.behaviors).toEqual(
      FIXTURE_SPAWN_CARD.behaviors.map(toBehaviorInstance),
    );
    expect(currentAttribute(state, blue, "seedRange")).toBe(
      STARTING_SEED_RANGE_VALUE,
    );
    expect(
      seedCoverage(state, BLUE_TEAM_ID).has(indexOf(state.board, 1, 1)),
    ).toBe(true);
  });

  it("plants the sacred trees, which belong to nobody", () => {
    const engine = createTestEngine();
    const { state } = engine;

    engine.placeFixtures(LAYOUT);

    for (const { x, y } of LAYOUT.sacredTrees) {
      expect(cellAt(state.board, x, y)).toMatchObject({
        essenceId: SACRED_TREE_ESSENCE_ID,
        playerId: NEUTRAL_PLAYER_ID,
        teamId: NEUTRAL_TEAM_ID,
        behaviors: SACRED_TREE_FIXTURE.behaviors.map(toBehaviorInstance),
        origin: "fixture",
      });
    }
    expect(state.board.cells.size).toBe(
      LAYOUT.spawns.length + LAYOUT.sacredTrees.length,
    );
    // Un arbre que personne ne tient n'ouvre de portée à personne.
    const tree = cellAt(state.board, 3, 3)!;
    expect(currentAttribute(state, tree, "seedRange")).toBe(0);
    expect(seedCoverage(state, NEUTRAL_TEAM_ID).size).toBe(0);
  });

  it("makes a sacred tree as immune to damage as a spawn", () => {
    const engine = createTestEngine();
    const { state } = engine;
    engine.placeFixtures(LAYOUT);
    const spawn = cellAt(state.board, 1, 1)!;
    const tree = cellAt(state.board, 3, 3)!;
    const hit = 50;

    expect(currentAttribute(state, tree, "damageResistance")).toBe(
      currentAttribute(state, spawn, "damageResistance"),
    );
    for (const origin of ["cell", "world"] as const) {
      expect(applyHit(state, tree, hit, origin)[0]!.damage).toBe(
        resolveDamage(hit, currentAttribute(state, spawn, "damageResistance")),
      );
    }
    expect(tree.life).toBe(
      matchContent(state).essences.get(SACRED_TREE_ESSENCE_ID).initialState
        .life,
    );
  });

  it("leaves the fixtures where they are, cycle after cycle", () => {
    const engine = createTestEngine();
    engine.placeFixtures(LAYOUT);
    const before = [...engine.state.board.cells.values()].map(
      ({ lifeId, life }) => ({ lifeId, life }),
    );

    for (let cycle = 0; cycle < 30; cycle++) stepOnce(engine);

    expect(
      [...engine.state.board.cells.values()].map(({ lifeId, life }) => ({
        lifeId,
        life,
      })),
    ).toEqual(before);
  });

  it("tells what it placed, for the clients to see", () => {
    const engine = createTestEngine();
    const { board } = engine.state;

    engine.placeFixtures(LAYOUT);

    expect([...stepOnce(engine).touchedCells].sort()).toEqual(
      [...LAYOUT.spawns, ...LAYOUT.sacredTrees]
        .map(({ x, y }) => indexOf(board, x, y))
        .sort(),
    );
  });

  it.each<[string, MatchLayout]>([
    [
      "a player who is not in the match",
      { spawns: [{ playerId: "stranger", x: 1, y: 1 }], sacredTrees: [] },
    ],
    [
      "a spawn outside the grid",
      { spawns: [{ playerId: BLUE_PLAYER, x: 7, y: 1 }], sacredTrees: [] },
    ],
    [
      "a sacred tree outside the grid",
      { spawns: [], sacredTrees: [{ x: 3, y: -1 }] },
    ],
    [
      "a tile that is not a whole number",
      { spawns: [], sacredTrees: [{ x: 1.5, y: 2 }] },
    ],
    [
      "two fixtures on the same tile",
      {
        spawns: [{ playerId: BLUE_PLAYER, x: 3, y: 3 }],
        sacredTrees: [{ x: 3, y: 3 }],
      },
    ],
    [
      "a tile that already holds a cell",
      { spawns: [], sacredTrees: [{ x: 6, y: 6 }] },
    ],
    [
      "a pickup outside the grid",
      { spawns: [], sacredTrees: [], pickups: pickupAt(7, 1) },
    ],
    [
      "a pickup on a fixture",
      {
        spawns: [],
        sacredTrees: [{ x: 3, y: 3 }],
        pickups: pickupAt(3, 3),
      },
    ],
  ])("refuses %s, and then places nothing at all", (_, wrong) => {
    const engine = createTestEngine();
    spawnCells(engine, [{ x: 6, y: 6 }]);
    const before = structuredClone(engine.state);

    expect(() =>
      engine.placeFixtures({
        // Une disposition juste, à laquelle s'ajoute ce qui ne va pas.
        spawns: [{ playerId: RED_PLAYER, x: 5, y: 5 }, ...wrong.spawns],
        sacredTrees: [{ x: 1, y: 5 }, ...wrong.sacredTrees],
        pickups: wrong.pickups,
      }),
    ).toThrow(RangeError);

    expect(engine.state).toEqual(before);
  });
});
