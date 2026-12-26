import { describe, expect, it, vi } from "vitest";
import { GameClient } from "@/game/code/App/GameClient";
import { FakePlatform } from "@/game/code/Core/Runtime/FakePlatform";
import { appliedTick } from "@/game/code/Net/main";
import {
  SACRED_TREE_CAPTURE_BEHAVIOR,
  SACRED_TREE_CAPTURE_CYCLES,
  SACRED_TREE_FIXTURE,
  SACRED_TREE_GRANTED_BEHAVIORS,
  SACRED_TREE_POINTS,
} from "@/server/src/content/fixtures";
import { toBehaviorInstance } from "@/server/src/content/behaviorInstances";
import { SPORE_POWER } from "@/server/src/content/cards/CardPower";
import { NEUTRAL_PLAYER_ID } from "@/server/src/content/players";
import {
  BLUE_TEAM_ID,
  playerIdOf,
  RED_TEAM_ID,
} from "@/server/src/content/roster";
import {
  SPORE_DROP_OFFSETS,
  SPORE_GERMINATING_ORIGINS,
  SPORE_GERMINATION_NEIGHBORS,
} from "@/server/src/content/spores";
import { NEUTRAL_TEAM_ID } from "@/server/src/content/teams";
import type { ErrorCode } from "@/server/src/contracts/errors";
import { indexOf } from "@/server/src/engine/board/board";
import { spawnCells, surround } from "@/server/src/engine/Testing/fixtures";
import { TeamCatalogResource } from "@/game/code/Core/Contracts/Player.contract";
import { SporesExtractionResource } from "@/game/code/Map/main";
import type { GameFact, ReplicationFrame } from "@/game/code/Net/main";
import { LocalSession } from "../LocalSession";
import { BUSY_GAME, BUSY_SCRIPT, BUSY_SCRIPT_TICKS } from "./busyGame";
import { matchStateOf, worldStateOf } from "./worldState";

// Un test de règles : ses propres cartes et son propre barème.
vi.mock(
  "@/server/src/content/cards/CardCostTable",
  () => import("@/server/src/content/Testing/ruleCardCosts"),
);
vi.mock("@/server/src/content/cards/Card.catalog", async (original) =>
  (await import("@/server/src/content/Testing/ruleCards")).withRuleCards(
    await original(),
  ),
);

/** Une partie locale qui retient ce que ses trames ont annoncé. */
class RecordedSession extends LocalSession {
  readonly facts: GameFact[] = [];
  readonly frames: ReplicationFrame[] = [];

  override drainFrames(): ReplicationFrame[] {
    const frames = super.drainFrames();
    this.frames.push(...frames);
    for (const frame of frames) this.facts.push(...(frame.facts ?? []));
    return frames;
  }
}

/** Un client sans écran sur une partie locale. */
function open(session = new RecordedSession(BUSY_GAME)) {
  const client = new GameClient(new FakePlatform(), {}, session);
  const { world } = client.runtime;
  return { session, client, world };
}

/**
 * Joue le scénario pas à pas : les commandes d'un pas partent avant lui,
 * puis une frame du client fait avancer le moteur d'un pas, exactement.
 */
function playBusyScript(
  { session, client }: ReturnType<typeof open>,
  afterTick?: (tick: number) => void,
): void {
  for (let tick = 1; tick <= BUSY_SCRIPT_TICKS; tick += 1) {
    for (const command of BUSY_SCRIPT[tick] ?? []) session.send(command);
    client.frame(session.tickMs);
    expect(session.engine.state.tick).toBe(tick);
    afterTick?.(tick);
  }
}

describe("local game — the replica of a client", () => {
  it("shows the game before its first step", () => {
    const { session, client, world } = open();

    client.frame(0);

    expect(appliedTick(world)).toBe(0);
    expect(worldStateOf(world)).toEqual(matchStateOf(session.engine.state));
    // Le premier état vient en entier.
    expect(session.frames).toHaveLength(1);
    expect(session.frames[0]!.world?.full).toBe(true);
  });

  it("follows the engine step by step through a busy game", () => {
    const game = open();
    const { session, world } = game;
    let mostCells = 0;
    let mostModifiers = 0;

    playBusyScript(game, (tick) => {
      const shown = worldStateOf(world);
      // Comparaison pas à pas : une divergence se voit au pas où elle naît.
      expect(shown, `world after tick ${tick}`).toEqual(
        matchStateOf(session.engine.state),
      );
      expect(appliedTick(world)).toBe(tick);
      mostCells = Math.max(mostCells, shown.cells.length);
      mostModifiers = Math.max(mostModifiers, shown.modifiers.length);
    });

    // Le scénario a vraiment fait tourner la simulation.
    const final = worldStateOf(world);
    expect(mostCells).toBeGreaterThan(30);
    expect(mostModifiers).toBeGreaterThan(10);
    expect(final.cells.length).toBeGreaterThan(5);
    expect(final.clock.cycle).toBeGreaterThan(60);
    expect(final.createdCards.map(({ id }) => id)).toEqual(["custom:1"]);
    // Après le premier état, plus rien ne vient en entier.
    expect(session.frames.filter((frame) => frame.world?.full)).toHaveLength(1);
  });

  it("hears what the engine decided, as the facts its screens read", () => {
    const game = open();

    playBusyScript(game);

    const { facts } = game.session;
    expect([...new Set(facts.map(({ type }) => type))].sort()).toEqual([
      "card:created",
      "card:play-rejected",
      "card:played",
      "map:cleared",
    ]);
    // Un refus dit qui, quelle carte, et le code du serveur.
    expect(
      facts.flatMap((fact) =>
        fact.type === "card:play-rejected" ? [fact.payload] : [],
      )[0],
    ).toEqual({
      playerId: "player-1",
      cardId: "mushroom:cell",
      reason: "OUT_OF_SEED_RANGE" satisfies ErrorCode,
    });
    expect(
      facts.flatMap((fact) =>
        fact.type === "card:created" ? [fact.payload] : [],
      ),
    ).toEqual([{ playerId: "player-1", cardId: "custom:1" }]);
  });

  it("catches up in one frame when several steps went by", () => {
    const reference = open();
    playBusyScript(reference);
    const late = open();
    const { session, client, world } = late;

    // Le moteur avance seul ; le client ne regarde qu'à la fin.
    for (let tick = 1; tick <= BUSY_SCRIPT_TICKS; tick += 1) {
      for (const command of BUSY_SCRIPT[tick] ?? []) session.send(command);
      session.step();
    }
    client.frame(0);

    expect(appliedTick(world)).toBe(BUSY_SCRIPT_TICKS);
    expect(worldStateOf(world)).toEqual(matchStateOf(session.engine.state));
    expect(worldStateOf(world)).toEqual(worldStateOf(reference.world));
  });

  it("does not depend on how real time is sliced into frames", () => {
    const reference = open();
    const states: string[] = [];
    playBusyScript(reference, () =>
      states.push(JSON.stringify(matchStateOf(reference.session.engine.state))),
    );
    const { session, client, world } = open();
    const { engine } = session;
    // Durées de frame irrégulières : 144 Hz, 60 Hz, à-coups, frames vides.
    const frameDurations = [7, 16.7, 0, 33, 4, 120, 16.7, 9, 51, 1];
    const sliced: string[] = [];

    let frame = 0;
    while (engine.state.tick < BUSY_SCRIPT_TICKS) {
      // Les commandes du pas suivant partent avant qu'il ne commence.
      const ticksBefore = engine.state.tick;
      for (const command of BUSY_SCRIPT[ticksBefore + 1] ?? []) {
        session.send(command);
      }
      // Une frame à la fois, jusqu'à ce qu'un pas (et un seul) soit dû.
      do {
        client.frame(
          Math.min(
            frameDurations[frame++ % frameDurations.length]!,
            session.tickMs,
          ),
        );
      } while (engine.state.tick === ticksBefore);
      expect(engine.state.tick).toBe(ticksBefore + 1);
      sliced.push(JSON.stringify(matchStateOf(engine.state)));
    }

    expect(sliced).toEqual(states);
    expect(worldStateOf(world)).toEqual(worldStateOf(reference.world));
  });

  it("builds no frame while nothing happens", () => {
    const { session, client } = open();
    client.frame(0);
    const before = session.frames.length;

    // Moins d'un pas : le moteur n'a pas bougé.
    client.frame(session.tickMs / 4);
    client.frame(session.tickMs / 4);

    expect(session.frames).toHaveLength(before);
  });
});

describe("local game — sacred trees", () => {
  const [BLUE, RED] = [playerIdOf(1), playerIdOf(2)];
  const TREES = [
    { x: 4, y: 4 },
    { x: 8, y: 8 },
  ];
  const CYCLES = SACRED_TREE_CAPTURE_CYCLES;

  /** Un duel sur une petite carte : deux sacred-trees, à tenir tous les deux. */
  function duel() {
    return open(
      new RecordedSession({
        config: {
          gridWidth: 13,
          gridHeight: 13,
          teamCount: 2,
          playersPerTeam: 1,
          sacredTreeCount: TREES.length,
          sacredTreesToWin: TREES.length,
        },
        // Un cycle par pas.
        match: { simulation: { initialSpeed: 20, minSpeed: 0, maxSpeed: 20 } },
        layout: {
          spawns: [
            { playerId: BLUE, x: 1, y: 1 },
            { playerId: RED, x: 11, y: 11 },
          ],
          sacredTrees: TREES,
        },
      }),
    );
  }

  /** Le client tel qu'il montre la partie, après ce nombre de pas. */
  function after(
    { session, client, world }: ReturnType<typeof duel>,
    steps = 0,
  ) {
    for (let step = 0; step < steps; step += 1) client.frame(session.tickMs);
    const shown = worldStateOf(world);
    expect(shown).toEqual(matchStateOf(session.engine.state));
    return {
      ...shown,
      treeAt: ({ x, y }: { x: number; y: number }) =>
        shown.cells.find((cell) => cell.x === x && cell.y === y)!,
    };
  }

  it("starts with a spawn for each player and trees nobody holds", () => {
    const game = duel();
    game.client.frame(0);

    const shown = after(game);

    expect(shown.cells.filter((cell) => cell.playerId === BLUE)).toHaveLength(
      1,
    );
    expect(shown.cells.filter((cell) => cell.playerId === RED)).toHaveLength(1);
    for (const tree of TREES) {
      expect(shown.treeAt(tree)).toMatchObject({
        essenceId: SACRED_TREE_FIXTURE.essenceId,
        playerId: NEUTRAL_PLAYER_ID,
        teamId: NEUTRAL_TEAM_ID,
      });
    }
    expect(shown.points).toEqual({ [BLUE]: 0, [RED]: 0 });
    expect(shown.winnerTeamId).toBeNull();
  });

  it("shows the capture of a tree, its point, and the team that wins", () => {
    const game = duel();
    const { session } = game;
    const [first, second] = TREES as [(typeof TREES)[0], (typeof TREES)[0]];
    const blue = { playerId: BLUE, teamId: BLUE_TEAM_ID };
    game.client.frame(0);

    // Encerclé : la capture avance d'un cycle à chaque cycle.
    surround(session.engine, first.x, first.y, blue);
    const capturing = after(game, CYCLES - 1).treeAt(first);
    expect(capturing.playerId).toBe(NEUTRAL_PLAYER_ID);
    expect(capturing.behaviors).toEqual([
      expect.objectContaining({
        behaviorId: SACRED_TREE_CAPTURE_BEHAVIOR.id,
        state: { kind: "capture-progress", playerId: BLUE, cycles: CYCLES - 1 },
      }),
    ]);

    // Capturé : il est à ce joueur, avec ce que la capture lui accorde.
    const captured = after(game, 1);
    expect(captured.treeAt(first)).toMatchObject(blue);
    expect(
      captured.treeAt(first).behaviors.map(({ behaviorId }) => behaviorId),
    ).toEqual([
      SACRED_TREE_CAPTURE_BEHAVIOR.id,
      ...SACRED_TREE_GRANTED_BEHAVIORS.map(({ id }) => id),
    ]);
    expect(captured.points).toEqual({ [BLUE]: SACRED_TREE_POINTS, [RED]: 0 });
    expect(captured.winnerTeamId).toBeNull();

    // Le second arbre : l'équipe tient ce qu'il faut, la partie est gagnée.
    surround(session.engine, second.x, second.y, blue);
    const won = after(game, CYCLES);
    expect(won.points).toEqual({
      [BLUE]: SACRED_TREE_POINTS * TREES.length,
      [RED]: 0,
    });
    expect(won.winnerTeamId).toBe(BLUE_TEAM_ID);
    expect(won.winnerTeamId).not.toBe(RED_TEAM_ID);

    // Figée : le temps ne passe plus, et plus rien ne se joue.
    session.send({
      kind: "play-card",
      playerId: RED,
      cardId: "flora:flora-birth",
      origin: { x: 9, y: 9 },
      rotation: 0,
    });
    const frozen = after(game, 3);
    expect(frozen.clock.cycle).toBe(won.clock.cycle);
    expect(session.facts.at(-1)).toEqual({
      type: "card:play-rejected",
      payload: {
        playerId: RED,
        cardId: "flora:flora-birth",
        reason: "MATCH_ENDED" satisfies ErrorCode,
      },
    });
  });
});

describe("local game — spores", () => {
  const BLUE = { playerId: playerIdOf(1), teamId: BLUE_TEAM_ID };
  const CENTER = { x: 6, y: 6 };
  const CROSS = SPORE_DROP_OFFSETS.map(({ x, y }) => ({
    x: CENTER.x + x,
    y: CENTER.y + y,
    ...BLUE,
  })).sort((left, right) => left.y - right.y || left.x - right.x);

  /** Une petite carte, un cycle par pas : la croix tient autour du centre. */
  function meadow() {
    return open(
      new RecordedSession({
        config: {
          gridWidth: 13,
          gridHeight: 13,
          teamCount: 2,
          playersPerTeam: 1,
        },
        match: { simulation: { initialSpeed: 20, minSpeed: 0, maxSpeed: 20 } },
      }),
    );
  }

  /**
   * Spores qu'une plante sans pousse fait germer : ceux d'à côté, puis de
   * proche en proche si une plante née d'un spore sème à son tour.
   */
  function germinatedFrom<T extends { x: number; y: number }>(
    origin: { x: number; y: number },
    spores: ReadonlyArray<T>,
  ): T[] {
    const waiting = new Map(
      spores.map((spore) => [`${spore.x},${spore.y}`, spore]),
    );
    const taken: T[] = [];
    const plants = [origin];
    for (const plant of plants) {
      for (const { x, y } of SPORE_GERMINATION_NEIGHBORS) {
        const key = `${plant.x + x},${plant.y + y}`;
        const spore = waiting.get(key);
        if (!spore) continue;
        waiting.delete(key);
        taken.push(spore);
        if (SPORE_GERMINATING_ORIGINS.includes("spore")) plants.push(spore);
      }
    }
    return taken;
  }

  /** Une plante à spores meurt au centre : sa croix est sur la carte. */
  function dropCross(session: RecordedSession, step: () => void): void {
    const { state } = session.engine;
    // Essence sans pousse : adulte dès sa naissance, ses effets de mort jouent.
    spawnCells(session.engine, [
      {
        ...CENTER,
        ...BLUE,
        behaviors: [toBehaviorInstance(SPORE_POWER.behavior)],
      },
    ]);
    step();
    state.plants.condemned.add(indexOf(state.board, CENTER.x, CENTER.y));
    step();
  }

  it("shows the spores a dead plant leaves, then the plants that grow on them", () => {
    const { session, client, world } = meadow();
    client.frame(0);
    const shown = () => {
      const game = worldStateOf(world);
      expect(game).toEqual(matchStateOf(session.engine.state));
      return game;
    };

    dropCross(session, () => client.frame(session.tickMs));

    expect(shown().spores).toEqual(CROSS);
    expect(shown().cells).toEqual([]);
    // Le rendu les reçoit à la couleur de leur équipe.
    const { color } = world.resources
      .get(TeamCatalogResource)
      .get(BLUE_TEAM_ID)!;
    expect(
      world.resources.get(SporesExtractionResource).snapshot.spores,
    ).toEqual(
      expect.arrayContaining(CROSS.map(({ x, y }) => ({ x, y, color }))),
    );
    expect(
      world.resources.get(SporesExtractionResource).snapshot.spores,
    ).toHaveLength(CROSS.length);

    // Une plante sans pousse est posée au centre : ses voisins germent, et la
    // croix entière si les plantes nées d'un spore font germer à leur tour.
    spawnCells(session.engine, [
      { ...CENTER, ...BLUE, origin: SPORE_GERMINATING_ORIGINS[0]! },
    ]);
    client.frame(session.tickMs);

    const germinated = germinatedFrom(CENTER, CROSS);
    const left = CROSS.filter((spore) => !germinated.includes(spore));
    expect(germinated.length).toBeGreaterThan(0);
    expect(shown().spores).toEqual(left);
    expect(shown().cells).toHaveLength(1 + germinated.length);
    expect(
      world.resources.get(SporesExtractionResource).snapshot.spores,
    ).toHaveLength(left.length);
    // Après le premier état, les spores ne sont venus qu'en différences.
    expect(session.frames.filter((frame) => frame.world?.full)).toHaveLength(1);
  });

  it("gives a client who looks late the spores already on the map", () => {
    const { session, client, world } = meadow();

    // Le moteur avance seul ; le client ne regarde qu'à la fin.
    dropCross(session, () => session.step());
    client.frame(0);

    expect(worldStateOf(world)).toEqual(matchStateOf(session.engine.state));
    expect(worldStateOf(world).spores).toEqual(CROSS);
    expect(session.frames.at(-1)!.world?.full).toBe(true);
  });
});
