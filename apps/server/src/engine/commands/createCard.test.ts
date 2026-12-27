import { describe, expect, it, test } from "vitest";
import type { ErrorCode } from "@/shared/contracts/errors";
import { CARD_COST, cellCost } from "@/shared/content/cards/CardCost";
import { CARD_POWERS, SILENCER_POWER } from "@/shared/content/cards/CardPower";
import { ESSENCE_DEFINITIONS } from "@/shared/content/cards/Card.catalog";
import {
  CUSTOM_CARD_GRID_SIZE,
  customCardCost,
} from "@/shared/content/cards/CustomCard";
import { matchContent } from "../content";
import { removeFromHand } from "../player/hand";
import {
  BLUE_PLAYER,
  createTestEngine,
  RED_PLAYER,
  rejectionOf,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { Command } from "../types";

type CreateCard = Extract<Command, { type: "createCard" }>;
type Cells = CreateCard["cells"];

const CELLS: Cells = [
  { x: 1, y: 1, familyId: "mushroom" },
  { x: 2, y: 1, familyId: "flora" },
];

function create(overrides: Partial<CreateCard> = {}): CreateCard {
  return {
    type: "createCard",
    playerId: BLUE_PLAYER,
    commandId: "c1",
    cardId: "card:abc",
    label: "Ma carte",
    cells: CELLS,
    ...overrides,
  };
}

/** Toute la grille de création, avec tous les pouvoirs de la famille. */
function overBudgetCells(): Cells {
  const powerIds = CARD_POWERS.filter(({ familyIds }) =>
    familyIds.includes("flora"),
  ).map(({ id }) => id);
  const cells: Cells = [];
  for (let y = 0; y < CUSTOM_CARD_GRID_SIZE; y++) {
    for (let x = 0; x < CUSTOM_CARD_GRID_SIZE; x++) {
      cells.push({ x, y, familyId: "flora", powerIds });
    }
  }
  expect(
    customCardCost({ id: "draft", label: "draft", cells }),
  ).toBeGreaterThan(CARD_COST.maximum);
  return cells;
}

describe("createCard", () => {
  it("crée la carte sous l'identifiant reçu et la donne à son auteur", () => {
    const engine = createTestEngine();

    const result = stepWithoutCycle(engine, [create()]);

    expect(result.rejections).toEqual([]);
    expect(result.events).toEqual([
      {
        playerId: BLUE_PLAYER,
        type: "cardCreated",
        payload: { commandId: "c1", cardId: "card:abc" },
      },
    ]);
    expect(engine.state.cards.created).toEqual([
      { id: "card:abc", label: "Ma carte", cells: CELLS },
    ]);
    expect(engine.state.players.get(BLUE_PLAYER)!.hand).toContain("card:abc");
    expect(engine.state.players.get(RED_PLAYER)!.hand).not.toContain(
      "card:abc",
    );
    // Le catalogue de la partie la connaît, au coût recalculé de son dessin.
    const card = matchContent(engine.state).cards.getCard("card:abc")!;
    expect(card.label).toBe("Ma carte");
    expect(card.staminaCost).toBe(cellCost("mushroom") + cellCost("flora"));
  });

  it("accepte un champignon Silencer, au coût d'une cellule et d'un pouvoir", () => {
    const engine = createTestEngine();
    const cells: Cells = [
      { x: 0, y: 0, familyId: "mushroom", powerIds: [SILENCER_POWER.id] },
    ];

    const result = stepWithoutCycle(engine, [create({ cells })]);

    expect(result.rejections).toEqual([]);
    const card = matchContent(engine.state).cards.getCard("card:abc")!;
    expect(card.staminaCost).toBe(cellCost("mushroom") + CARD_COST.power);
    expect(card.rulesText).toContain(SILENCER_POWER.label);
  });

  it("garde sa propre copie du dessin", () => {
    const engine = createTestEngine();
    const cells: Cells = [{ x: 0, y: 0, familyId: "flora", powerIds: [] }];

    stepWithoutCycle(engine, [create({ cells })]);
    cells[0]!.powerIds!.push("poison");
    cells.push({ x: 1, y: 0, familyId: "flora" });

    expect(engine.state.cards.created[0]!.cells).toEqual([
      { x: 0, y: 0, familyId: "flora", powerIds: [] },
    ]);
  });

  it("rend la carte jouable dès la commande suivante du même pas", () => {
    const engine = createTestEngine({
      size: 20,
      initialHand: ["fixture:spawn"],
      cardRules: { staminaCostsDisabled: true },
    });
    const play = (commandId: string, cardId: string, x: number): Command => ({
      type: "playCard",
      playerId: BLUE_PLAYER,
      commandId,
      cardId,
      x,
      y: 4,
      rotation: 0,
    });

    const result = stepWithoutCycle(engine, [
      play("spawn", "fixture:spawn", 4),
      create(),
      play("custom", "card:abc", 7),
    ]);

    expect(result.rejections).toEqual([]);
    expect(
      [...engine.state.board.cells.values()].map(({ essenceId }) => essenceId),
    ).toEqual(["fixture", "mushroom", "flora"]);
  });

  it("note la carte comme créée pendant la partie, pour son auteur seul", () => {
    const engine = createTestEngine({ initialHand: ["mushroom:cell"] });

    stepWithoutCycle(engine, [create()]);

    expect(engine.state.players.get(BLUE_PLAYER)!.ownCards).toEqual([
      "card:abc",
    ]);
    expect(engine.state.players.get(RED_PLAYER)!.ownCards).toEqual([]);
  });

  it("remplace une carte créée pendant la partie, à sa place et sous son nom", () => {
    const engine = createTestEngine({ initialHand: ["mushroom:cell"] });
    stepWithoutCycle(engine, [
      create(),
      create({ commandId: "c2", cardId: "card:other", label: "Autre" }),
    ]);
    const cells: Cells = [{ x: 0, y: 0, familyId: "tree" }];

    const result = stepWithoutCycle(engine, [
      create({
        commandId: "c3",
        cardId: "card:next",
        label: "Custom 3",
        cells,
        editedCardId: "card:abc",
      }),
    ]);

    expect(result.rejections).toEqual([]);
    const player = engine.state.players.get(BLUE_PLAYER)!;
    expect(player.hand).toEqual(["mushroom:cell", "card:next", "card:other"]);
    expect(player.ownCards).toEqual(["card:other", "card:next"]);
    // Elle garde le nom de celle qu'elle remplace, que la partie connaît
    // toujours : ses cellules déjà posées ne changent pas.
    expect(engine.state.cards.created).toEqual([
      { id: "card:abc", label: "Ma carte", cells: CELLS },
      { id: "card:other", label: "Autre", cells: CELLS },
      { id: "card:next", label: "Ma carte", cells },
    ]);
  });

  it("ajoute une copie d'une carte avec laquelle le joueur est entré", () => {
    const engine = createTestEngine({ initialHand: ["mushroom:cell"] });

    const result = stepWithoutCycle(engine, [
      create({ editedCardId: "mushroom:cell" }),
    ]);

    expect(result.rejections).toEqual([]);
    const player = engine.state.players.get(BLUE_PLAYER)!;
    expect(player.hand).toEqual(["mushroom:cell", "card:abc"]);
    expect(player.ownCards).toEqual(["card:abc"]);
    expect(engine.state.cards.created).toEqual([
      { id: "card:abc", label: "Ma carte", cells: CELLS },
    ]);
  });

  it("oublie qu'une carte créée est en main quand elle la quitte", () => {
    const engine = createTestEngine({ initialHand: ["mushroom:cell"] });
    stepWithoutCycle(engine, [create()]);
    const player = engine.state.players.get(BLUE_PLAYER)!;

    removeFromHand(player, "card:abc");

    expect(player.hand).toEqual(["mushroom:cell"]);
    expect(player.ownCards).toEqual([]);
  });

  describe("refus, sans modifier l'état", () => {
    test.each<[ErrorCode, string, () => Partial<CreateCard>]>([
      ["PLAYER_NOT_FOUND", "auteur inconnu", () => ({ playerId: "ghost" })],
      ["CARD_NO_CELL", "dessin vide", () => ({ cells: [] })],
      [
        "CARD_NOT_IN_HAND",
        "carte modifiée absente de sa main",
        () => ({ editedCardId: "card:ghost" }),
      ],
      [
        "CARD_CELL_OUTSIDE_GRID",
        "cellule hors de la grille de création",
        () => ({
          cells: [{ x: CUSTOM_CARD_GRID_SIZE, y: 0, familyId: "flora" }],
        }),
      ],
      [
        "CARD_CELL_DUPLICATED",
        "deux cellules sur la même case",
        () => ({
          cells: [
            { x: 1, y: 1, familyId: "flora" },
            { x: 1, y: 1, familyId: "mushroom" },
          ],
        }),
      ],
      [
        "CARD_FAMILY_NOT_ALLOWED",
        "famille fermée à la création",
        () => ({ cells: [{ x: 0, y: 0, familyId: "fixture" }] }),
      ],
      [
        "CARD_FAMILY_NOT_ALLOWED",
        "famille dont les cartes ne se jouent pas",
        () => ({ cells: [{ x: 0, y: 0, familyId: "game-of-life" }] }),
      ],
      [
        "CARD_POWER_NOT_ALLOWED",
        "pouvoir inconnu",
        () => ({
          cells: [{ x: 0, y: 0, familyId: "flora", powerIds: ["missing"] }],
        }),
      ],
      [
        "CARD_OVER_BUDGET",
        "coût au-delà du maximum",
        () => ({
          cells: overBudgetCells(),
        }),
      ],
      [
        "CARD_ID_TAKEN",
        "identifiant d'une carte de la partie",
        () => ({ cardId: "mushroom:cell" }),
      ],
      [
        "CARD_ESSENCE_NOT_ALLOWED",
        "essence d'une famille fermée à la création",
        () => ({
          cells: [{ x: 0, y: 0, familyId: "flora", essenceId: "fixture" }],
        }),
      ],
    ])("%s : %s", (code, _label, overrides) => {
      const engine = createTestEngine();
      expect(rejectionOf(engine, create(overrides()))).toBe(code);
      expect(matchContent(engine.state).cards.getCard("card:abc")).toBe(
        undefined,
      );
    });

    test("CARD_POWER_NOT_ALLOWED : Silencer sur une autre famille que le champignon", () => {
      // Les familles ouvertes à la création, hors celle du Silencer.
      const others = ESSENCE_DEFINITIONS.filter(
        ({ id, creatable }) =>
          creatable !== false && !SILENCER_POWER.familyIds.includes(id),
      ).map(({ id }) => id);
      expect(others.length).toBeGreaterThan(0);
      for (const familyId of others) {
        const engine = createTestEngine();
        expect(
          rejectionOf(
            engine,
            create({
              cells: [{ x: 0, y: 0, familyId, powerIds: [SILENCER_POWER.id] }],
            }),
          ),
        ).toBe("CARD_POWER_NOT_ALLOWED");
        expect(matchContent(engine.state).cards.getCard("card:abc")).toBe(
          undefined,
        );
      }
    });

    test("CARD_ID_TAKEN : identifiant d'une carte déjà créée", () => {
      const engine = createTestEngine();
      stepWithoutCycle(engine, [create()]);
      expect(rejectionOf(engine, create({ playerId: RED_PLAYER }))).toBe(
        "CARD_ID_TAKEN",
      );
    });
  });
});
