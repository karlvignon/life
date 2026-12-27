import { describe, expect, it, vi } from "vitest";
import { CARD_COST, cellCost } from "@/shared/content/cards/CardCost";
import { GUARDIAN_POWER } from "@/shared/content/cards/CardPower";
import { GUARDIAN_TREE_CARD } from "@/shared/content/cards/Tree/guardian-tree.card";
import { DEFAULT_FAMILY_GROWTH_CYCLES } from "@/shared/content/growth";
import { DEFAULT_MAXIMUM_STAMINA } from "@/shared/content/playerBalance";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "@/shared/content/roster";
import { SIMULATION_TICK_MS } from "@/shared/content/simulationSpeed";
import { matchContent } from "./content";
import { GameEngine } from "./engine";
import {
  BLUE_PLAYER,
  createTestEngine,
  RED_PLAYER,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
} from "./Testing/fixtures";
import type { Command } from "./types";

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

function play(
  playerId: string,
  cardId: string,
  x: number,
  y: number,
  commandId = `${playerId}:${cardId}:${x}:${y}`,
): Command {
  return { type: "playCard", playerId, commandId, cardId, x, y, rotation: 0 };
}

describe("GameEngine.addPlayer", () => {
  it("deals the cards marked for the starting hand by default", () => {
    const engine = new GameEngine();
    engine.addPlayer("a", { teamId: BLUE_TEAM_ID });

    const starting = matchContent(engine.state)
      .cards.cards.filter((card) => card.inStartingHand)
      .map(({ id }) => id);
    expect(starting.length).toBeGreaterThan(0);
    expect(engine.state.players.get("a")).toMatchObject({
      id: "a",
      label: "a",
      teamId: BLUE_TEAM_ID,
      stamina: DEFAULT_MAXIMUM_STAMINA,
      hand: starting,
    });
  });

  it("prefers the hand of the player, then the hand of the match", () => {
    const engine = new GameEngine({ initialHand: ["mushroom:cell"] });
    engine.addPlayer("a", { teamId: BLUE_TEAM_ID });
    engine.addPlayer("b", {
      teamId: RED_TEAM_ID,
      hand: ["flora:cell", "flora:cell", "tree:cell"],
    });

    expect(engine.state.players.get("a")!.hand).toEqual(["mushroom:cell"]);
    // Une carte donnée deux fois n'y figure qu'une fois.
    expect(engine.state.players.get("b")!.hand).toEqual([
      "flora:cell",
      "tree:cell",
    ]);
  });

  it("brings in the cards a player created before the match", () => {
    const engine = new GameEngine();
    const own = {
      id: "custom:own",
      label: "Mine",
      cells: [{ x: 0, y: 0, familyId: "flora" }],
    };
    engine.addPlayer("a", {
      teamId: BLUE_TEAM_ID,
      hand: ["flora:cell", own.id],
      cards: [own],
    });

    expect(engine.state.cards.created).toEqual([own]);
    expect(engine.state.players.get("a")!.hand).toEqual(["flora:cell", own.id]);
    // La carte se joue comme toute autre carte de la partie.
    expect(matchContent(engine.state).cards.getCard(own.id)?.label).toBe(
      "Mine",
    );
  });

  it("leaves out a created card the match refuses, and takes it out of the hand", () => {
    const engine = new GameEngine();
    const first = {
      id: "custom:shared",
      label: "First",
      cells: [{ x: 0, y: 0, familyId: "flora" }],
    };
    engine.addPlayer("a", {
      teamId: BLUE_TEAM_ID,
      hand: [first.id],
      cards: [first],
    });
    const empty = { id: "custom:empty", label: "Empty", cells: [] };
    // Même identifiant qu'une carte déjà connue, puis un dessin sans cellule.
    engine.addPlayer("b", {
      teamId: RED_TEAM_ID,
      hand: [first.id, empty.id, "flora:cell"],
      cards: [{ ...first, label: "Second" }, empty],
    });

    expect(engine.state.cards.created).toEqual([first]);
    expect(engine.state.players.get("b")!.hand).toEqual(["flora:cell"]);
    expect(engine.state.players.get("a")!.hand).toEqual([first.id]);
  });

  it("keeps a player who is already in the match as they are", () => {
    const engine = new GameEngine();
    engine.addPlayer("a", { teamId: BLUE_TEAM_ID });
    const player = engine.state.players.get("a")!;
    player.stamina = 1;

    engine.addPlayer("a", { teamId: RED_TEAM_ID });

    expect(engine.state.players.get("a")).toBe(player);
    expect(player).toMatchObject({ teamId: BLUE_TEAM_ID, stamina: 1 });
  });

  it("refuses a team the match does not have", () => {
    const engine = new GameEngine();
    expect(() => engine.addPlayer("a", { teamId: "purple" })).toThrow(
      RangeError,
    );
    expect(engine.state.players.size).toBe(0);
  });

  it("iterates players in the order they entered", () => {
    const engine = new GameEngine();
    engine.addPlayer("zoe", { teamId: RED_TEAM_ID });
    engine.addPlayer("adam", { teamId: BLUE_TEAM_ID });

    expect([...engine.state.players.keys()]).toEqual(["zoe", "adam"]);
  });
});

describe("GameEngine.step", () => {
  it("counts its steps and opens one cycle when one is due", () => {
    const engine = createTestEngine();

    stepWithoutCycle(engine);
    expect(engine.state).toMatchObject({
      tick: 1,
      clock: { cycle: 0, cycleOpened: false },
    });

    stepOnce(engine);
    expect(engine.state).toMatchObject({
      tick: 2,
      clock: { cycle: 1, cycleOpened: true },
    });
  });

  it("recovers stamina before commands are paid for", () => {
    const engine = createTestEngine({
      size: 20,
      initialHand: ["fixture:spawn", "mushroom:cell"],
    });
    stepWithoutCycle(engine, [play(BLUE_PLAYER, "fixture:spawn", 4, 4)]);
    const cost = matchContent(engine.state).cards.getCard(
      "mushroom:cell",
    )!.staminaCost;
    const { staminaRecoveryPerCycle } = engine.state.rules;
    expect(staminaRecoveryPerCycle).toBeGreaterThan(0);
    // Il manque au joueur ce que le cycle va lui rendre.
    engine.state.players.get(BLUE_PLAYER)!.stamina =
      cost - staminaRecoveryPerCycle;

    const result = stepOnce(engine, [play(BLUE_PLAYER, "mushroom:cell", 6, 5)]);

    expect(result.rejections).toEqual([]);
    expect(engine.state.players.get(BLUE_PLAYER)!.stamina).toBe(0);
  });

  it("reports a refusal to its author with the id of the command", () => {
    const engine = createTestEngine({ initialHand: ["mushroom:cell"] });

    const result = stepWithoutCycle(engine, [
      play(RED_PLAYER, "mushroom:cell", 1, 1, "cmd-42"),
    ]);

    expect(result).toMatchObject({
      rejections: [
        {
          playerId: RED_PLAYER,
          commandId: "cmd-42",
          code: "OUT_OF_SEED_RANGE",
        },
      ],
      events: [],
    });
  });

  it("returns what changed during the step, once", () => {
    const engine = createTestEngine();
    spawnCells(engine, [{ x: 2, y: 3 }]);

    expect([...stepWithoutCycle(engine).touchedCells]).toEqual([3 * 7 + 2]);
    // Rien n'a bougé depuis : rien à projeter.
    const quiet = stepWithoutCycle(engine);
    expect(quiet.touchedCells.size).toBe(0);
    expect(quiet.touchedModifiers.size).toBe(0);
  });

  it("goes through the same states when given the same commands at the same steps", () => {
    const script: Record<number, Command[]> = {
      2: [
        play(BLUE_PLAYER, "flora:flora-birth", 2, 1),
        play(RED_PLAYER, "mushroom:mushroom-birth", 9, 8),
      ],
      5: [play(BLUE_PLAYER, "flora:toxic-bloom", 6, 4)],
      9: [play(RED_PLAYER, "tree:tree-birth", 10, 3)],
    };
    const run = () => {
      const engine = new GameEngine({
        simulation: { initialSpeed: 20, minSpeed: 0, maxSpeed: 20 },
        map: { gridWidth: 16, gridHeight: 12 },
      });
      engine.addPlayer(BLUE_PLAYER, { teamId: BLUE_TEAM_ID });
      engine.addPlayer(RED_PLAYER, { teamId: RED_TEAM_ID });
      engine.placeFixtures({
        spawns: [
          { playerId: BLUE_PLAYER, x: 4, y: 4 },
          { playerId: RED_PLAYER, x: 10, y: 7 },
        ],
        sacredTrees: [{ x: 13, y: 9 }],
      });
      for (let tick = 1; tick <= 60; tick++) {
        engine.step(SIMULATION_TICK_MS, script[tick] ?? []);
      }
      return engine.state;
    };

    const first = run();
    expect(first.board.cells.size).toBeGreaterThan(4);
    expect(first.board.lifeSequence).toBeGreaterThan(first.board.cells.size);
    expect(run()).toEqual(first);
  });

  it("plants a guardian tree, which guards the tiles around it once grown", () => {
    const engine = createTestEngine({
      size: 20,
      initialHand: ["fixture:spawn", GUARDIAN_TREE_CARD.id],
      gameData: { growthCycles: DEFAULT_FAMILY_GROWTH_CYCLES },
    });
    const { state } = engine;
    const player = state.players.get(BLUE_PLAYER)!;
    const guardedTiles = () =>
      [...state.attributes.modifiers.values()].filter(
        ({ modifier }) => modifier.attribute === "guard",
      );
    stepWithoutCycle(engine, [play(BLUE_PLAYER, "fixture:spawn", 4, 4)]);
    const before = player.stamina;

    const { rejections } = stepWithoutCycle(engine, [
      play(BLUE_PLAYER, GUARDIAN_TREE_CARD.id, 7, 5),
    ]);

    expect(rejections).toEqual([]);
    const tree = [...state.board.cells.values()].find(
      ({ essenceId }) => essenceId === "tree",
    )!;
    expect(tree.behaviors.map(({ behaviorId }) => behaviorId)).toContain(
      GUARDIAN_POWER.behavior.id,
    );
    // Une cellule et un pouvoir : le coût se déduit du barème.
    expect(before - player.stamina).toBe(cellCost("tree") + CARD_COST.power);

    // Tant qu'il pousse, il ne garde rien.
    const growth = DEFAULT_FAMILY_GROWTH_CYCLES.tree!;
    expect(growth).toBeGreaterThan(0);
    for (let cycle = 0; cycle < growth; cycle++) {
      expect(guardedTiles()).toEqual([]);
      stepOnce(engine);
    }

    const guard = guardedTiles();
    const behavior = GUARDIAN_POWER.behavior;
    if (behavior.kind !== "lifecycle.effects") throw new Error("not a hook");
    expect(guard).toHaveLength(behavior.onBirth!.length);
    expect(
      guard.every(
        ({ modifier, target }) =>
          modifier.sourceLifeId === tree.lifeId &&
          target.kind === "tile" &&
          Math.max(Math.abs(target.x - tree.x), Math.abs(target.y - tree.y)) ===
            1,
      ),
    ).toBe(true);
  });

  it("keeps a state made of plain data, empty of step leftovers", () => {
    const engine = createTestEngine({
      size: 20,
      initialHand: ["fixture:spawn", "flora:toxic-bloom"],
    });
    stepOnce(engine, [play(BLUE_PLAYER, "fixture:spawn", 4, 4)]);
    stepOnce(engine, [play(BLUE_PLAYER, "flora:toxic-bloom", 6, 4)]);
    for (let step = 0; step < 12; step++) stepOnce(engine);

    // Recopiable et comparable tel quel : ni classe, ni fonction.
    expect(structuredClone(engine.state)).toEqual(engine.state);
    expect(engine.state.plants.condemned.size).toBe(0);
    expect(engine.state.board.touched.size).toBe(0);
    expect(engine.state.attributes.touched.size).toBe(0);
  });
});
