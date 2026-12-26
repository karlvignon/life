import { describe, expect, it, test } from "vitest";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "../../content/roster";
import { cellAt } from "../board/board";
import { matchContent } from "../content";
import type { GameEngine } from "../engine";
import {
  BLUE_PLAYER,
  createTestEngine,
  RED_PLAYER,
  rejectionOf,
  spawnCells,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { Command } from "../types";

type PlayCard = Extract<Command, { type: "playCard" }>;

/** Carte à usage unique, posable sans portée : 1 Fixture au centre d'un 3×3. */
const SPAWN = "fixture:spawn";
/** Cartes d'une seule cellule. */
const MUSHROOM = "mushroom:cell";
const FLORA = "flora:cell";
const HAND = [SPAWN, MUSHROOM, FLORA];

/** Case où la Spawn jouée en (4, 4) pose sa Fixture. */
const FIXTURE = { x: 5, y: 5 };

function setup(): GameEngine {
  return createTestEngine({ size: 20, initialHand: HAND });
}

function play(overrides: Partial<PlayCard> = {}): PlayCard {
  return {
    type: "playCard",
    playerId: BLUE_PLAYER,
    commandId: "c1",
    cardId: MUSHROOM,
    x: FIXTURE.x + 1,
    y: FIXTURE.y,
    rotation: 0,
    ...overrides,
  };
}

/** Pose la Fixture du joueur bleu : son équipe peut semer autour. */
function openSeedRange(engine: GameEngine): void {
  const result = stepWithoutCycle(engine, [
    play({ commandId: "spawn", cardId: SPAWN, x: 4, y: 4 }),
  ]);
  expect(result.rejections).toEqual([]);
}

function costOf(engine: GameEngine, cardId: string): number {
  return matchContent(engine.state).cards.getCard(cardId)!.staminaCost;
}

describe("playCard", () => {
  it("pose la carte, débite son coût du catalogue et l'annonce à son joueur", () => {
    const engine = setup();
    openSeedRange(engine);
    const player = engine.state.players.get(BLUE_PLAYER)!;
    const before = player.stamina;

    const result = stepWithoutCycle(engine, [play()]);

    expect(result.rejections).toEqual([]);
    expect(result.events).toEqual([
      {
        playerId: BLUE_PLAYER,
        type: "cardPlayed",
        payload: { commandId: "c1", cardId: MUSHROOM },
      },
    ]);
    expect(cellAt(engine.state.board, FIXTURE.x + 1, FIXTURE.y)).toMatchObject({
      essenceId: "mushroom",
      playerId: BLUE_PLAYER,
      teamId: BLUE_TEAM_ID,
      bornAtCycle: engine.state.clock.cycle,
    });
    expect(costOf(engine, MUSHROOM)).toBeGreaterThan(0);
    expect(player.stamina).toBe(before - costOf(engine, MUSHROOM));
    // Une carte ordinaire reste en main.
    expect(player.hand).toContain(MUSHROOM);
  });

  it("retire de la main une carte à usage unique, une fois posée", () => {
    const engine = setup();

    openSeedRange(engine);

    expect(engine.state.players.get(BLUE_PLAYER)!.hand).not.toContain(SPAWN);
    expect(cellAt(engine.state.board, FIXTURE.x, FIXTURE.y)).toMatchObject({
      essenceId: "fixture",
    });
  });

  it("signe les cellules de l'équipe du joueur, lue dans l'état", () => {
    const engine = setup();

    stepWithoutCycle(engine, [
      play({ playerId: RED_PLAYER, cardId: SPAWN, x: 4, y: 4 }),
    ]);

    expect(cellAt(engine.state.board, FIXTURE.x, FIXTURE.y)).toMatchObject({
      playerId: RED_PLAYER,
      teamId: RED_TEAM_ID,
    });
  });

  it("tourne le motif autour de la case visée", () => {
    const engine = createTestEngine({
      size: 20,
      initialHand: [SPAWN, "mushroom:horizontal-line"],
    });
    openSeedRange(engine);
    const card = matchContent(engine.state).cards.getCard(
      "mushroom:horizontal-line",
    )!;
    const { width, height } = card.pattern.getBounds();
    expect(width).toBeGreaterThan(height);

    stepWithoutCycle(engine, [
      play({ cardId: card.id, x: 3, y: 3, rotation: 90 }),
    ]);

    // Couchée, la ligne devient une colonne : même case de départ.
    const mushrooms = [...engine.state.board.cells.values()].filter(
      ({ essenceId }) => essenceId === "mushroom",
    );
    expect(mushrooms).toHaveLength(card.pattern.getCells().length);
    expect(new Set(mushrooms.map(({ x }) => x)).size).toBe(height);
    expect(new Set(mushrooms.map(({ y }) => y)).size).toBe(width);
    expect(mushrooms.every((cell) => cell.rotationDegrees === 90)).toBe(true);
  });

  it("change le propriétaire d'une cellule de la même essence, sans la remplacer", () => {
    const engine = setup();
    openSeedRange(engine);
    const [existing] = spawnCells(engine, [
      {
        x: FIXTURE.x + 1,
        y: FIXTURE.y,
        essenceId: "mushroom",
        playerId: RED_PLAYER,
        teamId: RED_TEAM_ID,
        life: 40,
      },
    ]);
    const { lifeId, bornAtCycle } = existing!;

    const result = stepWithoutCycle(engine, [play({ rotation: 180 })]);

    expect(result.rejections).toEqual([]);
    const cell = cellAt(engine.state.board, FIXTURE.x + 1, FIXTURE.y)!;
    expect(cell).toBe(existing);
    expect(cell).toMatchObject({
      lifeId,
      bornAtCycle,
      life: 40,
      playerId: BLUE_PLAYER,
      teamId: BLUE_TEAM_ID,
      rotationDegrees: 180,
    });
    // Elle porte désormais les comportements de la carte.
    expect(cell.behaviors.map(({ behaviorId }) => behaviorId)).toEqual(
      matchContent(engine.state)
        .cards.getCard(MUSHROOM)!
        .behaviors.map(({ behaviorId }) => behaviorId),
    );
  });

  it("joue gratuitement une fois les coûts coupés, quoi que le joueur possède", () => {
    const engine = createTestEngine({
      size: 20,
      initialHand: HAND,
      cardRules: { staminaCostsDisabled: true },
    });
    openSeedRange(engine);
    const player = engine.state.players.get(BLUE_PLAYER)!;
    player.stamina = 0;

    const result = stepWithoutCycle(engine, [play()]);

    expect(result.rejections).toEqual([]);
    expect(player.stamina).toBe(0);
  });

  it("fait voir à la seconde commande d'un pas ce que la première a changé", () => {
    const engine = setup();

    // La carte à usage unique a quitté la main quand la seconde arrive.
    const result = stepWithoutCycle(engine, [
      play({ commandId: "first", cardId: SPAWN, x: 4, y: 4 }),
      play({ commandId: "second", cardId: SPAWN, x: 10, y: 10 }),
      // La Fixture posée par la première ouvre la portée de la troisième.
      play({ commandId: "third" }),
    ]);

    expect(result.rejections).toEqual([
      { playerId: BLUE_PLAYER, commandId: "second", code: "CARD_NOT_IN_HAND" },
    ]);
    expect(engine.state.board.cells.size).toBe(2);
  });

  describe("refus, sans modifier l'état", () => {
    test("PLAYER_NOT_FOUND : le joueur n'est pas dans la partie", () => {
      const engine = setup();
      openSeedRange(engine);
      expect(rejectionOf(engine, play({ playerId: "ghost" }))).toBe(
        "PLAYER_NOT_FOUND",
      );
    });

    test("CARD_NOT_IN_HAND : la carte n'est pas dans sa main", () => {
      const engine = setup();
      openSeedRange(engine);
      expect(rejectionOf(engine, play({ cardId: "tree:cell" }))).toBe(
        "CARD_NOT_IN_HAND",
      );
    });

    test("CARD_UNKNOWN : sa main cite une carte que la partie ne connaît pas", () => {
      const engine = setup();
      engine.addPlayer("p3", { teamId: BLUE_TEAM_ID, hand: ["missing"] });
      expect(
        rejectionOf(engine, play({ playerId: "p3", cardId: "missing" })),
      ).toBe("CARD_UNKNOWN");
    });

    test("CELL_OUT_OF_BOUNDS : une case du motif sort de la carte", () => {
      const engine = setup();
      openSeedRange(engine);
      expect(rejectionOf(engine, play({ x: 99 }))).toBe("CELL_OUT_OF_BOUNDS");
    });

    test("ESSENCE_CONFLICT : la case porte une cellule d'une autre essence", () => {
      const engine = setup();
      openSeedRange(engine);
      spawnCells(engine, [
        { x: FIXTURE.x + 1, y: FIXTURE.y, essenceId: "flora" },
      ]);
      // Elle n'est plus un nouveau-né : le pas du refus n'a plus rien à en faire.
      stepWithoutCycle(engine);
      expect(rejectionOf(engine, play())).toBe("ESSENCE_CONFLICT");
    });

    test("OUT_OF_SEED_RANGE : aucune alliée n'ouvre de portée jusque-là", () => {
      const engine = setup();
      openSeedRange(engine);
      expect(rejectionOf(engine, play({ x: 18, y: 18 }))).toBe(
        "OUT_OF_SEED_RANGE",
      );
    });

    test("OUT_OF_SEED_RANGE : la portée d'une autre équipe ne compte pas", () => {
      const engine = setup();
      openSeedRange(engine);
      expect(rejectionOf(engine, play({ playerId: RED_PLAYER }))).toBe(
        "OUT_OF_SEED_RANGE",
      );
    });

    test("NOT_ENOUGH_STAMINA : il ne peut pas payer le coût réel de la carte", () => {
      const engine = setup();
      openSeedRange(engine);
      engine.state.players.get(BLUE_PLAYER)!.stamina =
        costOf(engine, MUSHROOM) - 1;
      expect(rejectionOf(engine, play())).toBe("NOT_ENOUGH_STAMINA");
    });

    test("la règle de pose est expliquée avant le paiement", () => {
      const engine = setup();
      openSeedRange(engine);
      engine.state.players.get(BLUE_PLAYER)!.stamina = 0;
      expect(rejectionOf(engine, play({ x: 18, y: 18 }))).toBe(
        "OUT_OF_SEED_RANGE",
      );
    });

    test("une carte à usage unique refusée reste en main", () => {
      const engine = setup();
      expect(rejectionOf(engine, play({ cardId: SPAWN, x: 99 }))).toBe(
        "CELL_OUT_OF_BOUNDS",
      );
      expect(engine.state.players.get(BLUE_PLAYER)!.hand).toContain(SPAWN);
    });
  });
});
