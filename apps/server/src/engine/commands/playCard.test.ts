import { describe, expect, it, test, vi } from "vitest";
import {
  SPORE_TRAIL_BEHAVIOR,
  SPORE_TRAIL_CARD,
} from "@/shared/content/cards/Flora/spore-trail.card";
import { NO_GROWTH_CYCLES } from "@/shared/content/growth";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "@/shared/content/roster";
import { SPORE_TRAIL_RANGE } from "@/shared/content/spores";
import { projectCard } from "@/shared/content/cards/CardPlacement";
import {
  cellAt,
  dropSpore,
  gridOf,
  indexOf,
  isInside,
  sporeAt,
} from "../board/board";
import { seedCoverage } from "../cards/seeding";
import { matchContent } from "../content";
import type { GameEngine } from "../engine";
import {
  BLUE_PLAYER,
  createTestEngine,
  RED_PLAYER,
  rejectionOf,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { Command } from "../types";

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

  it("ne pose que les cases vides d'un motif qui recouvre des cellules vivantes", () => {
    const LINE = "mushroom:horizontal-line";
    const engine = createTestEngine({ size: 20, initialHand: [SPAWN, LINE] });
    openSeedRange(engine);
    const { board } = engine.state;
    const command = play({ cardId: LINE, x: 3, y: 3 });
    const pattern = projectCard(
      gridOf(board),
      matchContent(engine.state).cards.getCard(LINE)!,
      command,
      command.rotation,
    ).cells.map(({ x, y }) => ({ x, y }));
    expect(pattern.length).toBeGreaterThan(2);
    // Deux cases du motif sont déjà vivantes : une alliée de la même essence,
    // une adverse d'une autre.
    const [ally, enemy, ...empty] = pattern;
    const [allied, hostile] = spawnCells(engine, [
      { ...ally!, essenceId: "mushroom", life: 40, origin: "evolution" },
      {
        ...enemy!,
        essenceId: "flora",
        playerId: RED_PLAYER,
        teamId: RED_TEAM_ID,
        rotationDegrees: 90,
      },
    ]);
    stepWithoutCycle(engine);
    const before = [allied!, hostile!].map((cell) => structuredClone(cell));
    const player = engine.state.players.get(BLUE_PLAYER)!;
    const stamina = player.stamina;

    const result = stepWithoutCycle(engine, [command]);

    expect(result.rejections).toEqual([]);
    // Les vivantes n'ont pas bougé : ni propriétaire, ni vie, ni identité.
    expect(cellAt(board, ally!.x, ally!.y)).toBe(allied);
    expect(cellAt(board, enemy!.x, enemy!.y)).toBe(hostile);
    expect([allied, hostile]).toEqual(before);
    // La différence est posée, et rien d'autre.
    for (const { x, y } of empty) {
      expect(cellAt(board, x, y)).toMatchObject({
        essenceId: "mushroom",
        playerId: BLUE_PLAYER,
        origin: "card",
        bornAtCycle: engine.state.clock.cycle,
      });
    }
    expect(board.cells.size).toBe(1 + pattern.length);
    // Seules les cases posées sont annoncées.
    for (const { x, y } of [ally!, enemy!]) {
      expect(result.touchedCells).not.toContain(indexOf(board, x, y));
    }
    // La carte coûte son prix entier.
    expect(player.stamina).toBe(stamina - costOf(engine, LINE));
  });

  it("ne demande la portée de semis que pour les cases qu'elle pose", () => {
    const LINE = "mushroom:horizontal-line";
    const engine = createTestEngine({ size: 20, initialHand: [SPAWN, LINE] });
    openSeedRange(engine);
    const { board } = engine.state;
    const coverage = seedCoverage(engine.state, BLUE_TEAM_ID);
    // Une ligne à cheval sur le bord de la portée : dedans d'un côté, dehors
    // de l'autre.
    const card = matchContent(engine.state).cards.getCard(LINE)!;
    const straddling = (() => {
      for (let y = 0; y < board.height; y++) {
        for (let x = 0; x < board.width; x++) {
          const cells = projectCard(gridOf(board), card, { x, y }, 0).cells;
          if (!cells.every((cell) => isInside(board, cell.x, cell.y))) continue;
          if (
            cells.some((cell) =>
              board.cells.has(indexOf(board, cell.x, cell.y)),
            )
          )
            continue;
          const inside = cells.filter((cell) =>
            coverage.has(indexOf(board, cell.x, cell.y)),
          );
          if (inside.length > 0 && inside.length < cells.length) {
            return { x, y, cells, inside };
          }
        }
      }
      throw new Error("no placement straddles the seed range");
    })();
    const command = play({ cardId: LINE, x: straddling.x, y: straddling.y });

    // Tant que ses cases hors de portée sont vides, la carte est refusée.
    expect(rejectionOf(engine, command)).toBe("OUT_OF_SEED_RANGE");

    // Une fois ces cases vivantes, elle n'a plus à les poser.
    const outside = straddling.cells.filter(
      (cell) => !straddling.inside.includes(cell),
    );
    spawnCells(
      engine,
      outside.map(({ x, y }) => ({
        x,
        y,
        playerId: RED_PLAYER,
        teamId: RED_TEAM_ID,
      })),
    );
    stepWithoutCycle(engine);
    // La portée se relit : les nouvelles venues ne sont pas de l'équipe.
    const result = stepWithoutCycle(engine, [command]);

    expect(result.rejections).toEqual([]);
    for (const { x, y } of straddling.inside) {
      expect(cellAt(board, x, y)).toMatchObject({ playerId: BLUE_PLAYER });
    }
    for (const { x, y } of outside) {
      expect(cellAt(board, x, y)).toMatchObject({ playerId: RED_PLAYER });
    }
  });

  it("efface le spore de la case où une cellule est posée, même adverse", () => {
    const engine = setup();
    openSeedRange(engine);
    const { board } = engine.state;
    const target = play();
    const red = { playerId: RED_PLAYER, teamId: RED_TEAM_ID };
    dropSpore(board, target.x, target.y, red);
    // Hors du motif : celui-ci reste.
    dropSpore(board, target.x, target.y + 3, red);
    stepWithoutCycle(engine);

    const result = stepWithoutCycle(engine, [target]);

    expect(result.rejections).toEqual([]);
    expect(cellAt(board, target.x, target.y)).toMatchObject({
      playerId: BLUE_PLAYER,
    });
    expect(sporeAt(board, target.x, target.y)).toBeUndefined();
    expect(sporeAt(board, target.x, target.y + 3)).toEqual(red);
    expect(result.touchedSpores).toEqual(
      new Set([indexOf(board, target.x, target.y)]),
    );
  });

  it("pose une SporeTrail tournée, qui sème sa traînée devant elle à sa mort", () => {
    const engine = createTestEngine({
      size: 2 * SPORE_TRAIL_RANGE + 10,
      initialHand: [SPAWN, SPORE_TRAIL_CARD.id],
      // Adulte dès la pose : la mort d'une pousse ne laisserait rien.
      gameData: { growthCycles: NO_GROWTH_CYCLES },
      cardRules: { staminaCostsDisabled: true },
    });
    openSeedRange(engine);
    const { board, plants } = engine.state;

    // Tournée d'un quart de tour : son « devant » est l'est.
    const played = stepWithoutCycle(engine, [
      play({ cardId: SPORE_TRAIL_CARD.id, rotation: 90 }),
    ]);

    expect(played.rejections).toEqual([]);
    const flower = [...board.cells.values()].find(
      ({ essenceId }) => essenceId === "flora",
    )!;
    expect(flower).toMatchObject({
      playerId: BLUE_PLAYER,
      rotationDegrees: 90,
      origin: "card",
    });
    expect(flower.behaviors.map(({ behaviorId }) => behaviorId)).toContain(
      SPORE_TRAIL_BEHAVIOR.id,
    );

    plants.condemned.add(indexOf(board, flower.x, flower.y));
    stepOnce(engine);

    expect(cellAt(board, flower.x, flower.y)).toBeUndefined();
    expect([...board.spores.keys()].sort((a, b) => a - b)).toEqual(
      Array.from({ length: SPORE_TRAIL_RANGE }, (_, step) =>
        indexOf(board, flower.x + step + 1, flower.y),
      ),
    );
    expect(
      new Set([...board.spores.values()].map(({ teamId }) => teamId)),
    ).toEqual(new Set([BLUE_TEAM_ID]));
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

    test.each([
      [
        "d'une autre essence, adverse",
        { essenceId: "flora", playerId: RED_PLAYER, teamId: RED_TEAM_ID },
      ],
      ["de la même essence, alliée", { essenceId: "mushroom" }],
    ])(
      "CELL_OCCUPIED : la case porte une cellule vivante %s",
      (_, occupant) => {
        const engine = setup();
        openSeedRange(engine);
        spawnCells(engine, [{ x: FIXTURE.x + 1, y: FIXTURE.y, ...occupant }]);
        // Elle n'est plus un nouveau-né : le pas du refus n'a plus rien à en faire.
        stepWithoutCycle(engine);
        expect(rejectionOf(engine, play())).toBe("CELL_OCCUPIED");
      },
    );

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
