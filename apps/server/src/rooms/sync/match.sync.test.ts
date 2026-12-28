import { describe, expect, it, vi } from "vitest";
import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import {
  CARD_POWERS,
  SPORE_POWER,
  THORNBURST_POWER,
} from "@/shared/content/cards/CardPower";
import {
  SACRED_TREE_CAPTURE_BEHAVIOR,
  SACRED_TREE_CAPTURE_CYCLES,
  SACRED_TREE_ESSENCE_ID,
  SACRED_TREE_POINTS,
} from "@/shared/content/fixtures";
import type { MatchLayout } from "@/shared/content/matchLayout";
import {
  NEUTRAL_OWNER_RANK,
  NEUTRAL_PLAYER_ID,
} from "@/shared/content/players";
import { PICKUP_KINDS } from "@/shared/content/loots";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "@/shared/content/roster";
import { NEUTRAL_TEAM_ID } from "@/shared/content/teams";
import { SIMULATION_TICK_MS } from "@/shared/content/simulationSpeed";
import { NO_GROWTH_CYCLES } from "@/shared/content/growth";
import {
  sporeDropOffsetsOf,
  SPORE_DROP_RANGE,
  SPORE_GERMINATING_ORIGINS,
  sporeGerminationNeighborsOf,
} from "@/shared/content/spores";
import { dropSpore, indexOf } from "../../engine/board/board";
import { GameEngine } from "../../engine/engine";
import {
  BLUE_PLAYER,
  createTestEngine,
  createTestEngineWith,
  RED_PLAYER,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
  surround,
} from "../../engine/Testing/fixtures";
import type { Command, StepResult } from "../../engine/types";
import {
  CELL_ATTRIBUTE_PRECISION,
  MatchSchema,
  NO_WAYPOINT,
  PickupSchema,
} from "@/shared/schema/MatchSchema";
import { syncMatch } from "./match.sync";
import { readEngine, readSchema } from "./Testing/readMatch";
import { createSchemaLink } from "./Testing/schemaLink";

// Un test de règles : ses propres cartes et son propre barème.
vi.mock(
  "@/shared/content/cards/CardCostTable",
  () => import("@/shared/content/Testing/ruleCardCosts"),
);
vi.mock("@/shared/content/cards/Card.catalog", async (original) =>
  (await import("@/shared/content/Testing/ruleCards")).withRuleCards(
    await original(),
  ),
);

const ADA = "account-ada";
const BOB = "account-bob";
const WIDTH = 16;
const HEIGHT = 12;

function play(playerId: string, cardId: string, x: number, y: number): Command {
  const commandId = `${playerId}:${cardId}:${x}:${y}`;
  return { type: "playCard", playerId, commandId, cardId, x, y };
}

/** Un pouvoir qu'une cellule de cette famille peut porter. */
const powerOf = (familyId: string): string =>
  CARD_POWERS.find(({ familyIds }) =>
    (familyIds as ReadonlyArray<string>).includes(familyId),
  )!.id;

/**
 * Disposition de départ : le spawn de chacun, d'où il sème, et un
 * sacred-tree, qui n'est à personne.
 */
const LAYOUT: MatchLayout = {
  spawns: [
    { playerId: ADA, x: 4, y: 4 },
    { playerId: BOB, x: 10, y: 7 },
  ],
  sacredTrees: [{ x: 14, y: 10 }],
};

/** Une partie qui touche à tout ce que le Schema transporte. */
const SCRIPT: Readonly<Record<number, Command[]>> = {
  2: [
    play(ADA, "flora:flora-birth", 2, 1),
    play(BOB, "mushroom:mushroom-birth", 9, 8),
  ],
  4: [
    {
      type: "createCard",
      playerId: ADA,
      commandId: "create",
      cardId: "card:ada-1",
      label: "Ada's card",
      cells: [
        { x: 0, y: 0, familyId: "flora", powerIds: [powerOf("flora")] },
        { x: 1, y: 0, familyId: "mushroom" },
      ],
    },
  ],
  5: [play(ADA, "flora:toxic-bloom", 6, 4)],
  6: [play(ADA, "card:ada-1", 4, 5)],
  8: [
    {
      type: "setWeatherOverride",
      playerId: BOB,
      commandId: "storm",
      override: { enabled: true, windStrength: 7.5, degrees: -12.25 },
    },
  ],
  9: [play(BOB, "tree:four-corners", 10, 3)],
  14: [
    {
      type: "setCardRules",
      playerId: ADA,
      commandId: "free",
      staminaCostsDisabled: true,
    },
    { type: "setSpeed", playerId: ADA, commandId: "slow", stepsPerSecond: 10 },
  ],
  30: [
    {
      type: "setWeatherOverride",
      playerId: BOB,
      commandId: "calm",
      override: null,
    },
  ],
};
const SCRIPT_TICKS = 60;

/** Une partie à deux, son Schema, et ce que Colyseus en ferait. */
function setup() {
  const engine = new GameEngine({
    simulation: { initialSpeed: 20, minSpeed: 0, maxSpeed: 20 },
    map: { gridWidth: WIDTH, gridHeight: HEIGHT },
    // De quoi payer toutes les cartes du script.
    gameData: { staminaRecoveryPerCycle: 10 },
  });
  engine.addPlayer(ADA, { teamId: BLUE_TEAM_ID, label: "Ada" });
  engine.addPlayer(BOB, { teamId: RED_TEAM_ID, label: "Bob" });
  engine.placeFixtures(LAYOUT);
  const schema = new MatchSchema();
  syncMatch(engine.state, schema);
  const link = createSchemaLink(schema);
  /** Joue un pas, le projette, et l'envoie aux clients. */
  const step = (commands: Command[] = [], dtMs = SIMULATION_TICK_MS) => {
    const result = engine.step(dtMs, commands);
    syncMatch(engine.state, schema, result);
    link.flush();
    return result;
  };
  return { engine, schema, link, step };
}

describe("syncMatch", () => {
  it("gives every client the state of the engine, step after step", () => {
    const { engine, schema, link, step } = setup();
    const ada = link.join(schema.players.get(ADA));
    const watcher = link.join();
    const seen = { cells: 0, modifiers: 0, created: 0, rejections: 0 };

    for (let tick = 1; tick <= SCRIPT_TICKS; tick++) {
      const result = step(SCRIPT[tick] ?? []);
      const expected = readEngine(engine.state);

      expect(readSchema(ada.state, WIDTH), `tick ${tick}`).toEqual(expected);
      expect(readSchema(watcher.state, WIDTH), `tick ${tick}`).toEqual(
        expected,
      );
      seen.cells = Math.max(seen.cells, expected.cells.length);
      seen.modifiers = Math.max(seen.modifiers, expected.modifiers.length);
      seen.created = expected.createdCards.length;
      seen.rejections += result.rejections.length;
    }

    // La partie a bien fait vivre ce qu'on compare.
    expect(seen.rejections).toBe(0);
    expect(seen.cells).toBeGreaterThan(10);
    expect(seen.modifiers).toBeGreaterThan(0);
    expect(seen.created).toBe(1);
    expect(engine.state.board.lifeSequence).toBeGreaterThan(seen.cells);
  });

  it("gives a client who arrives mid-game the whole of it", () => {
    const { engine, schema, link, step } = setup();
    for (let tick = 1; tick <= 20; tick++) step(SCRIPT[tick] ?? []);

    const late = link.join(schema.players.get(BOB));

    expect(readSchema(late.state, WIDTH)).toEqual(readEngine(engine.state));
    // Et il suit la suite comme les autres.
    for (let tick = 21; tick <= 40; tick++) step(SCRIPT[tick] ?? []);
    expect(readSchema(late.state, WIDTH)).toEqual(readEngine(engine.state));
  });

  it("shows a hand to its owner only, and its size to everyone", () => {
    const { engine, schema, link, step } = setup();
    const ada = link.join(schema.players.get(ADA));
    const bob = link.join(schema.players.get(BOB));
    const watcher = link.join();
    const handOf = (client: typeof ada, playerId: string) => [
      ...(client.state.players.get(playerId)!.hand ?? []),
    ];
    const engineHand = (playerId: string) =>
      engine.state.players.get(playerId)!.hand;
    const dealt = engineHand(ADA).length;
    expect(dealt).toBeGreaterThan(0);

    expect(handOf(ada, ADA)).toEqual(engineHand(ADA));
    expect(handOf(ada, BOB)).toEqual([]);
    expect(handOf(bob, BOB)).toEqual(engineHand(BOB));
    expect(handOf(bob, ADA)).toEqual([]);
    expect(handOf(watcher, ADA)).toEqual([]);
    expect(handOf(watcher, BOB)).toEqual([]);
    for (const client of [ada, bob, watcher]) {
      expect(client.state.players.get(ADA)!.handCount).toBe(dealt);
    }

    // Une carte de plus en main : seule Ada l'apprend, tous en voient le compte.
    step(SCRIPT[4]);
    expect(engineHand(ADA)).toHaveLength(dealt + 1);
    expect(engineHand(ADA)).toContain("card:ada-1");
    expect(handOf(ada, ADA)).toEqual(engineHand(ADA));
    expect(handOf(bob, ADA)).toEqual([]);
    expect(handOf(watcher, ADA)).toEqual([]);
    expect(bob.state.players.get(ADA)!.handCount).toBe(dealt + 1);
    // La carte créée, elle, est connue de tous : elle peut être jouée.
    expect(bob.state.createdCards.at(0)!.id).toBe("card:ada-1");
    // Qu'elle soit la sienne, créée pendant la partie, ne regarde qu'Ada.
    const ownCardsOf = (client: typeof ada) => [
      ...(client.state.players.get(ADA)!.ownCards ?? []),
    ];
    expect(ownCardsOf(ada)).toEqual(["card:ada-1"]);
    expect(ownCardsOf(bob)).toEqual([]);
    expect(ownCardsOf(watcher)).toEqual([]);
  });

  it("shows a waypoint to its owner only", () => {
    const { engine, schema, link, step } = setup();
    const ada = link.join(schema.players.get(ADA));
    const bob = link.join(schema.players.get(BOB));
    const watcher = link.join();
    const waypointOf = (client: typeof ada, playerId: string) =>
      client.state.players.get(playerId)!.waypoint ?? NO_WAYPOINT;
    const setWaypoint = (
      playerId: string,
      position: { x: number; y: number } | null,
    ): Command => ({
      type: "setWaypoint",
      playerId,
      commandId: `${playerId}:waypoint`,
      position,
    });
    const at = (x: number, y: number) => indexOf(engine.state.board, x, y);

    for (const client of [ada, bob, watcher]) {
      expect(waypointOf(client, ADA)).toBe(NO_WAYPOINT);
      expect(waypointOf(client, BOB)).toBe(NO_WAYPOINT);
    }

    step([setWaypoint(ADA, { x: 5, y: 3 })]);
    expect(waypointOf(ada, ADA)).toBe(at(5, 3));
    expect(waypointOf(bob, ADA)).toBe(NO_WAYPOINT);
    expect(waypointOf(watcher, ADA)).toBe(NO_WAYPOINT);

    // Chacun le sien : Bob pose, Ada déplace, personne n'apprend rien de l'autre.
    step([setWaypoint(BOB, { x: 9, y: 9 }), setWaypoint(ADA, { x: 6, y: 3 })]);
    expect(waypointOf(ada, ADA)).toBe(at(6, 3));
    expect(waypointOf(ada, BOB)).toBe(NO_WAYPOINT);
    expect(waypointOf(bob, BOB)).toBe(at(9, 9));
    expect(waypointOf(bob, ADA)).toBe(NO_WAYPOINT);
    expect(waypointOf(watcher, BOB)).toBe(NO_WAYPOINT);

    step([setWaypoint(ADA, null)]);
    expect(waypointOf(ada, ADA)).toBe(NO_WAYPOINT);
    expect(waypointOf(bob, BOB)).toBe(at(9, 9));

    // Celui qui arrive en cours de partie ne reçoit que le sien.
    const late = link.join(schema.players.get(BOB));
    expect(waypointOf(late, BOB)).toBe(at(9, 9));
    step([setWaypoint(ADA, { x: 2, y: 2 })]);
    expect(waypointOf(late, ADA)).toBe(NO_WAYPOINT);
  });

  it("sends nothing about the cells on a step that changes none", () => {
    const { engine, schema, link, step } = setup();
    const client = link.join();
    for (let tick = 1; tick <= 10; tick++) step(SCRIPT[tick] ?? []);
    expect(engine.state.board.cells.size).toBeGreaterThan(10);

    // Un pas sans cycle : seul le compteur de pas avance.
    const idle = step([], 0);

    expect(idle.touchedCells.size).toBe(0);
    const idleBytes = client.lastBytes;
    // Et relire toute la partie ne trouve rien de plus à envoyer.
    syncMatch(engine.state, schema);
    link.flush();
    expect(client.lastBytes).toBeLessThanOrEqual(idleBytes);
    // Bien moins qu'une seule cellule : le pas, et rien d'autre.
    expect(idleBytes).toBeLessThan(16);
    expect(readSchema(client.state, WIDTH)).toEqual(readEngine(engine.state));
  });

  it("drops from a cell the power it lost by using it", () => {
    const { engine, schema, link, step } = setup();
    const client = link.join();
    const [cell] = spawnCells(engine, [
      {
        x: 7,
        y: 7,
        playerId: ADA,
        behaviors: [toBehaviorInstance(THORNBURST_POWER.behavior)],
      },
    ]);
    syncMatch(engine.state, schema);
    link.flush();
    const seen = () =>
      readSchema(client.state, WIDTH).cells.find(
        ({ lifeId }) => lifeId === cell!.lifeId,
      )!.behaviors;
    expect(seen()).toHaveLength(1);

    // Sa naissance est déjà lue : seul le retrait signale encore la case.
    engine.state.board.touched.clear();
    step([], 0);

    expect(seen()).toEqual([]);
    expect(cell!.bequest).toHaveLength(1);
  });

  it("only rereads the cells a step touched", () => {
    const { engine, schema, step } = setup();
    for (let tick = 1; tick <= 10; tick++) step(SCRIPT[tick] ?? []);
    const [index, cell] = [...engine.state.board.cells].at(-1)!;
    const before = schema.cells.get(String(index))!.life;

    // Une écriture que le moteur n'a pas signalée : elle n'est pas relue.
    cell.life = before - 1;
    step([], 0);
    expect(schema.cells.get(String(index))!.life).toBe(before);

    // Une relecture complète la retrouve.
    syncMatch(engine.state, schema);
    expect(schema.cells.get(String(index))!.life).toBe(before - 1);
  });

  it("tells a new life from the one that was on the tile before", () => {
    const engine = createTestEngineWith([]);
    const schema = new MatchSchema();
    const link = createSchemaLink(schema);
    const sync = (result: StepResult | null = null) => {
      syncMatch(engine.state, schema, result);
      link.flush();
    };
    sync();
    const client = link.join();
    const lifeAt = () => readSchema(client.state, 7).cells[0];

    spawnCells(engine, [{ x: 2, y: 2 }]);
    sync(stepWithoutCycle(engine));
    const first = lifeAt()!;
    expect(first).toMatchObject({ x: 2, y: 2, bornAtCycle: 0 });

    // Elle meurt et une autre naît sur la même case, entre deux envois.
    engine.state.plants.condemned.add(2 * 7 + 2);
    const death = stepOnce(engine);
    spawnCells(engine, [{ x: 2, y: 2, essenceId: "mushroom" }]);
    const birth = stepWithoutCycle(engine);
    sync({
      ...birth,
      touchedCells: new Set([...death.touchedCells, ...birth.touchedCells]),
    });

    expect(lifeAt()).toMatchObject({ x: 2, y: 2, essenceId: "mushroom" });
    expect(lifeAt()!.lifeId).not.toBe(first.lifeId);
    expect(readSchema(client.state, 7)).toEqual(readEngine(engine.state));
  });

  it("carries a fractional cell attribute within the precision of the contract", () => {
    const engine = createTestEngineWith([]);
    const schema = new MatchSchema();
    const link = createSchemaLink(schema);
    const third = 100 / 3;
    spawnCells(engine, [
      {
        x: 1,
        y: 1,
        life: third,
        maximumLife: 2 * third,
        reproductionPoints: third,
      },
      // Un entier voyage tel quel.
      { x: 2, y: 1, life: 77, maximumLife: 100, reproductionPoints: 3 },
    ]);
    syncMatch(engine.state, schema);
    const [fractional, whole] = readSchema(link.join().state, 7).cells;

    for (const [received, sent] of [
      [fractional!.life, third],
      [fractional!.maximumLife, 2 * third],
      [fractional!.reproductionPoints, third],
    ] as const) {
      expect(Math.abs(received - sent)).toBeLessThanOrEqual(
        CELL_ATTRIBUTE_PRECISION,
      );
    }
    expect(whole).toMatchObject({
      life: 77,
      maximumLife: 100,
      reproductionPoints: 3,
    });
  });

  it("carries the other fractional values exactly", () => {
    const { engine, schema, link, step } = setup();
    const client = link.join();
    engine.state.players.get(ADA)!.stamina = 100 / 3;
    step(SCRIPT[8]);
    step([
      {
        type: "setSpeed",
        playerId: ADA,
        commandId: "s",
        stepsPerSecond: 1 / 3,
      },
    ]);
    step();

    expect(client.state.players.get(ADA)!.stamina).toBe(
      engine.state.players.get(ADA)!.stamina,
    );
    expect(client.state.clock.stepsPerSecond).toBe(1 / 3);
    expect(client.state.weather.degrees).toBe(-12.25);
    expect(schema.weather.windStrength).toBe(
      engine.state.weather.snapshot.windStrength,
    );
  });

  it("leaves every client the starting fixtures only when the map is cleared", () => {
    const { engine, link, step } = setup();
    const client = link.join();
    // Jusqu'à ce que des cellules adultes aient posé leurs modificateurs.
    for (let tick = 1; client.state.modifiers.size === 0; tick++) {
      expect(tick).toBeLessThanOrEqual(SCRIPT_TICKS);
      step(SCRIPT[tick] ?? []);
    }
    expect(client.state.cells.size).toBeGreaterThan(10);

    step([{ type: "clearMap", playerId: ADA, commandId: "clear" }], 0);

    expect(client.state.cells.size).toBe(
      LAYOUT.spawns.length + LAYOUT.sacredTrees.length,
    );
    expect(client.state.modifiers.size).toBe(0);
    expect(readSchema(client.state, WIDTH)).toEqual(readEngine(engine.state));
  });

  it("drops what the engine no longer has when it rereads everything", () => {
    const { engine, schema, step } = setup();
    for (let tick = 1; schema.modifiers.size === 0; tick++) {
      expect(tick).toBeLessThanOrEqual(SCRIPT_TICKS);
      step(SCRIPT[tick] ?? []);
    }
    expect(schema.cells.size).toBeGreaterThan(10);

    // Le moteur repart d'une carte vide, sans rien signaler.
    engine.state.board.cells.clear();
    engine.state.attributes.modifiers.clear();
    syncMatch(engine.state, schema);

    expect(schema.cells.size).toBe(0);
    expect(schema.modifiers.size).toBe(0);
  });

  it("follows the spores: dropped, germinated, replaced, covered, cleared", () => {
    // Les plantes poussent : un clone ne fait pas germer le spore suivant
    // dans le même pas, la chaîne se lit étape par étape.
    const growthCycles = 2;
    const engine = createTestEngine({
      size: 4 * SPORE_DROP_RANGE,
      gameData: { growthCycles: { ...NO_GROWTH_CYCLES, static: growthCycles } },
    });
    const { state } = engine;
    const { board } = state;
    const schema = new MatchSchema();
    syncMatch(state, schema);
    const link = createSchemaLink(schema);
    const client = link.join();
    const step = (commands: Command[] = [], cycle = true) => {
      const result = cycle
        ? stepOnce(engine, commands)
        : stepWithoutCycle(engine, commands);
      syncMatch(state, schema, result);
      link.flush();
      expect(readSchema(client.state, board.width)).toEqual(readEngine(state));
      return result;
    };
    const growUp = () => {
      for (let cycle = 0; cycle < growthCycles; cycle++) step();
    };

    // Une plante adulte meurt : sa croix de spores arrive chez le client.
    const center = { x: board.width / 2, y: board.height / 2 };
    spawnCells(engine, [
      { ...center, behaviors: [toBehaviorInstance(SPORE_POWER.behavior)] },
    ]);
    growUp();
    state.plants.condemned.add(indexOf(board, center.x, center.y));
    step();
    expect(client.state.spores.size).toBe(sporeDropOffsetsOf("square").length);

    // Une plante devient adulte au même endroit : les spores à côté germent.
    const beside = sporeDropOffsetsOf("square").filter((offset) =>
      sporeGerminationNeighborsOf("square").some(
        ({ x, y }) => x === offset.x && y === offset.y,
      ),
    );
    expect(beside.length).toBeGreaterThan(0);
    expect(beside.length).toBeLessThan(sporeDropOffsetsOf("square").length);
    // Une plante dont l'origine fait germer, quel que soit le réglage.
    spawnCells(engine, [{ ...center, origin: SPORE_GERMINATING_ORIGINS[0]! }]);
    growUp();
    expect(client.state.spores.size).toBe(
      sporeDropOffsetsOf("square").length - beside.length,
    );
    expect(client.state.cells.size).toBe(1 + beside.length);

    // Le spore d'un autre joueur tombe sur une case qui en portait un.
    const [index] = board.spores.keys();
    const tile = {
      x: index! % board.width,
      y: Math.floor(index! / board.width),
    };
    const red = { playerId: RED_PLAYER, teamId: RED_TEAM_ID };
    dropSpore(board, tile.x, tile.y, red);
    step([], false);
    expect(readSchema(client.state, board.width).spores).toContainEqual({
      ...tile,
      ...red,
    });

    // Une cellule prend la case : le spore disparaît.
    spawnCells(engine, [{ ...tile, ...red }]);
    const covered = step([], false);
    expect(covered.touchedSpores).toEqual(new Set([index]));
    expect(client.state.spores.has(String(index))).toBe(false);

    // La carte vidée ne garde aucun spore.
    expect(client.state.spores.size).toBeGreaterThan(0);
    step(
      [{ type: "clearMap", playerId: BLUE_PLAYER, commandId: "clear" }],
      false,
    );
    expect(client.state.spores.size).toBe(0);
  });

  it("follows the pickups: placed, picked up, cleared", () => {
    const engine = createTestEngine();
    const { state } = engine;
    const { width } = state.board;
    engine.placeFixtures({
      spawns: [],
      sacredTrees: [],
      pickups: {
        sites: PICKUP_KINDS.map((kind, index) => ({
          x: 1 + index,
          y: 2,
          kind,
        })),
        seed: 5,
      },
    });
    const schema = new MatchSchema();
    // Un pickup que le moteur ne tient plus : la relecture entière l'ôte.
    schema.pickups.set("0", new PickupSchema());
    syncMatch(state, schema);
    const link = createSchemaLink(schema);
    const client = link.join();
    const step = (commands: Command[] = []) => {
      const result = stepWithoutCycle(engine, commands);
      syncMatch(state, schema, result);
      link.flush();
      expect(readSchema(client.state, width)).toEqual(readEngine(state));
      return result;
    };
    expect(readSchema(client.state, width)).toEqual(readEngine(state));
    expect(client.state.pickups.size).toBe(PICKUP_KINDS.length);
    step();

    spawnCells(engine, [{ x: 1, y: 2 }]);
    expect(step().touchedPickups).toEqual(
      new Set([indexOf(state.board, 1, 2)]),
    );
    expect(client.state.pickups.size).toBe(PICKUP_KINDS.length - 1);

    // La carte vidée retrouve ceux du lancement.
    step([{ type: "clearMap", playerId: BLUE_PLAYER, commandId: "clear" }]);
    expect(client.state.pickups.size).toBe(PICKUP_KINDS.length);
  });

  it("gives a client who arrives the spores already on the map, and drops the stale ones", () => {
    const engine = createTestEngine();
    const { state } = engine;
    const blue = { playerId: BLUE_PLAYER, teamId: BLUE_TEAM_ID };
    dropSpore(state.board, 1, 1, blue);
    dropSpore(state.board, 2, 5, { playerId: RED_PLAYER, teamId: RED_TEAM_ID });
    // Celui d'une plante que personne ne tenait.
    dropSpore(state.board, 4, 4, {
      playerId: NEUTRAL_PLAYER_ID,
      teamId: NEUTRAL_TEAM_ID,
    });
    const schema = new MatchSchema();
    syncMatch(state, schema);
    const client = createSchemaLink(schema).join();

    expect(readSchema(client.state, state.board.width)).toEqual(
      readEngine(state),
    );
    expect(client.state.spores.size).toBe(3);
    expect(
      client.state.spores.get(String(4 + 4 * state.board.width))!.owner,
    ).toBe(NEUTRAL_OWNER_RANK);

    // Le moteur n'en a plus, sans rien signaler : la relecture complète suit.
    state.board.spores.clear();
    syncMatch(state, schema);
    expect(schema.spores.size).toBe(0);
  });

  it("follows a sacred tree from nobody to its captor, with the points and the winner", () => {
    const engine = createTestEngine({ size: 9, victory: { sacredTrees: 1 } });
    engine.placeFixtures({ spawns: [], sacredTrees: [{ x: 4, y: 4 }] });
    const schema = new MatchSchema();
    syncMatch(engine.state, schema);
    const link = createSchemaLink(schema);
    const client = link.join();
    const step = () => {
      syncMatch(engine.state, schema, stepOnce(engine));
      link.flush();
    };
    const seen = () => readSchema(client.state, 9);
    const treeOf = (match: ReturnType<typeof seen>) =>
      match.cells.find(
        ({ essenceId }) => essenceId === SACRED_TREE_ESSENCE_ID,
      )!;
    const tree = String(4 * 9 + 4);

    // À personne : un rang qui n'est celui d'aucun joueur.
    expect(client.state.cells.get(tree)!.owner).toBe(NEUTRAL_OWNER_RANK);
    expect(treeOf(seen()).playerId).toBe(NEUTRAL_PLAYER_ID);

    surround(engine, 4, 4);
    step();
    // La capture en cours se lit dans ses comportements.
    expect(treeOf(seen()).behaviors).toEqual([
      {
        behaviorId: SACRED_TREE_CAPTURE_BEHAVIOR.id,
        inheritanceRemaining: SACRED_TREE_CAPTURE_BEHAVIOR.inheritableScore,
        state: { kind: "capture-progress", playerId: BLUE_PLAYER, cycles: 1 },
      },
    ]);
    expect(seen()).toEqual(readEngine(engine.state));
    expect(seen().winnerTeamId).toBeNull();

    for (let cycle = 1; cycle < SACRED_TREE_CAPTURE_CYCLES; cycle++) step();

    expect(client.state.cells.get(tree)!.owner).toBe(
      client.state.players.get(BLUE_PLAYER)!.rank,
    );
    expect(client.state.players.get(BLUE_PLAYER)!.points).toBe(
      SACRED_TREE_POINTS,
    );
    expect(client.state.players.get(RED_PLAYER)!.points).toBe(0);
    expect(client.state.winnerTeamId).toBe(BLUE_TEAM_ID);
    expect(seen()).toEqual(readEngine(engine.state));
    // Un client qui arrive après la fin la retrouve.
    expect(readSchema(link.join().state, 9)).toEqual(readEngine(engine.state));
  });

  it("refuses a cell whose owner is not in the game", () => {
    const engine = createTestEngineWith([]);
    spawnCells(engine, [{ x: 1, y: 1, playerId: "stranger" }]);

    expect(() => syncMatch(engine.state, new MatchSchema())).toThrow(
      "unknown player",
    );
  });
});
