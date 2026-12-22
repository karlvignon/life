import { CUSTOM_CARD_GRID_SIZE } from "@/shared/cards/CustomCard";
import { NO_GROWTH_CYCLES } from "@/shared/contracts/Growth";
import { describe, expect, it } from "vitest";
import { registerGameSimulation } from "../../App/registerGameSimulation";
import { CellSpatialResource } from "../../Core/Contracts/Cell.contract";
import {
  PlayerIndexResource,
  StaminaComponentType,
} from "../../Core/Contracts/Player.contract";
import { SystemPhase } from "../../Core/ECS/System";
import { FakePlatform } from "../../Core/Runtime/FakePlatform";
import { GameRuntime } from "../../Core/Runtime/GameRuntime";
import { CardHandComponentType } from "../Components/CardHand.component";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import {
  type CardCommand,
  CardCommandQueueResource,
} from "../Resources/CardCommandQueue.resource";
import { type CardFactMap, CardFacts } from "../Resources/CardFacts.resource";
import { CardRulesResource } from "../Resources/CardRules.resource";
import { CARDS_SYSTEMS } from "../SystemNames";

const BLUE = "local-player";
const RED = "local-player-3";
/** Carte 1×1 qui se pose sans portée préalable. */
const START = "mushroom:start";
/** Carte 1×1 qui exige une portée de semis. */
const CELL = "mushroom:cell";
/** Carte à usage unique, 3×3 avec une seule cellule au centre. */
const SPAWN = "fixture:spawn";

type PlayCard = Extract<CardCommand, { kind: "play-card" }>;

function setup(initialHand: ReadonlyArray<string> = [START, CELL, SPAWN]) {
  const runtime = new GameRuntime();
  registerGameSimulation(runtime, new FakePlatform(320, 240), {
    simulation: { initialSpeed: 0, minSpeed: 0, maxSpeed: 10 },
    map: { gridWidth: 20, gridHeight: 15, cellSize: 16 },
    initialHand,
    gameData: { staminaRecoveryPerSecond: 0, growthCycles: NO_GROWTH_CYCLES },
  });
  const world = runtime.world;
  const queue = world.resources.get(CardCommandQueueResource);
  const catalog = world.resources.get(CardCatalogResource);
  const facts: Partial<{
    [K in keyof CardFactMap]: CardFactMap[K][];
  }> = {};
  // Les faits vivent une frame : on les relève avant qu'elle se termine.
  runtime.addSystem({
    name: "test.collect-facts",
    phase: SystemPhase.PostSimulation,
    execute: () => {
      const channel = CardFacts.of(world);
      for (const kind of [
        "card:played",
        "card:play-rejected",
        "card:created",
        "card:create-rejected",
      ] as const) {
        const read = channel.read(kind);
        if (read.length === 0) continue;
        (facts[kind] as unknown[] | undefined) = [
          ...(facts[kind] ?? []),
          ...read,
        ];
      }
    },
  });
  const entityOf = (playerId: string) =>
    world.resources.get(PlayerIndexResource).get(playerId)!;
  return {
    runtime,
    world,
    queue,
    catalog,
    facts,
    costOf: (cardId: string) => catalog.getCard(cardId)!.staminaCost,
    stamina: (playerId = BLUE) =>
      world.requireComponent(entityOf(playerId), StaminaComponentType),
    hand: (playerId = BLUE) =>
      world.requireComponent(entityOf(playerId), CardHandComponentType).cardIds,
    cellCount: () => world.resources.get(CellSpatialResource).size,
    play(command: Partial<PlayCard> = {}): void {
      queue.enqueue({
        kind: "play-card",
        playerId: BLUE,
        cardId: START,
        origin: { x: 5, y: 5 },
        rotation: 0,
        ...command,
      });
    },
  };
}

describe("cards.commands — play-card", () => {
  it("places the card, debits its catalog cost once and announces it", () => {
    const game = setup();

    game.play();
    game.runtime.tick(0);

    expect(game.cellCount()).toBe(1);
    expect(game.stamina().current).toBe(
      game.stamina().maximum - game.costOf(START),
    );
    expect(game.facts).toEqual({
      "card:played": [{ playerId: BLUE, cardId: START }],
    });
    // Rien ne reste en file : la frame suivante ne rejoue pas la carte.
    game.runtime.tick(0);
    expect(game.cellCount()).toBe(1);
  });

  it("refuses a card that is not in the hand of the player who plays it", () => {
    const game = setup([START]);

    // La carte existe au catalogue, mais ce joueur ne l'a pas.
    game.play({ cardId: SPAWN });
    game.runtime.tick(0);

    expect(game.cellCount()).toBe(0);
    expect(game.stamina().current).toBe(game.stamina().maximum);
    expect(game.facts["card:play-rejected"]).toEqual([
      { playerId: BLUE, cardId: SPAWN, reason: "not-in-hand" },
    ]);
  });

  it("refuses a player who cannot pay the real cost of the card", () => {
    const game = setup();
    game.stamina().current = game.costOf(START) - 1;

    game.play();
    game.runtime.tick(0);

    expect(game.cellCount()).toBe(0);
    expect(game.stamina().current).toBe(game.costOf(START) - 1);
    expect(game.facts["card:play-rejected"]).toEqual([
      { playerId: BLUE, cardId: START, reason: "insufficient-stamina" },
    ]);
  });

  it("ignores anything a forged command adds to its data", () => {
    const game = setup();
    game.stamina().current = 0;

    // Un coût glissé dans la commande n'est lu nulle part.
    game.queue.enqueue({
      kind: "play-card",
      playerId: BLUE,
      cardId: START,
      origin: { x: 5, y: 5 },
      rotation: 0,
      staminaCost: 0,
      teamId: "red",
    } as CardCommand);
    game.runtime.tick(0);

    expect(game.cellCount()).toBe(0);
    expect(game.facts["card:play-rejected"]?.[0]?.reason).toBe(
      "insufficient-stamina",
    );
  });

  it("explains a placement refused by the map before asking for payment", () => {
    const game = setup();
    game.stamina().current = 0;

    // Hors portée de semis et sans stamina : la règle de pose parle d'abord.
    game.play({ cardId: CELL });
    game.runtime.tick(0);

    expect(game.facts["card:play-rejected"]).toEqual([
      { playerId: BLUE, cardId: CELL, reason: "out-of-seed-range" },
    ]);
  });

  it.each<[string, Partial<PlayCard>, string]>([
    ["an unknown player", { playerId: "nobody" }, "unknown-player"],
    ["an unknown card", { cardId: "nope" }, "not-in-hand"],
    [
      "a rotation that is not a quarter turn",
      { rotation: 45 as 0 },
      "invalid-command",
    ],
    [
      "a target that is not a cell",
      { origin: { x: 1.5, y: 2 } },
      "invalid-command",
    ],
    ["a missing target", { origin: undefined }, "invalid-command"],
    ["a target off the map", { origin: { x: 99, y: 0 } }, "out-of-bounds"],
  ])("refuses %s without throwing", (_label, command, reason) => {
    const game = setup();

    game.play(command);
    game.runtime.tick(0);

    expect(game.cellCount()).toBe(0);
    expect(game.stamina().current).toBe(game.stamina().maximum);
    expect(game.facts["card:play-rejected"]?.[0]?.reason).toBe(reason);
  });

  it("uses up a single-use card once, even when it is played twice in a frame", () => {
    const game = setup();

    game.play({ cardId: SPAWN, origin: { x: 4, y: 4 } });
    game.play({ cardId: SPAWN, origin: { x: 9, y: 9 } });
    game.runtime.tick(0);

    expect(game.cellCount()).toBe(1);
    expect(game.hand()).not.toContain(SPAWN);
    expect(game.stamina().current).toBe(
      game.stamina().maximum - game.costOf(SPAWN),
    );
    expect(game.facts).toEqual({
      "card:played": [{ playerId: BLUE, cardId: SPAWN }],
      "card:play-rejected": [
        { playerId: BLUE, cardId: SPAWN, reason: "not-in-hand" },
      ],
    });
  });

  it("keeps a single-use card whose placement is refused", () => {
    const game = setup();

    game.play({ cardId: SPAWN, origin: { x: 99, y: 99 } });
    game.runtime.tick(0);

    expect(game.hand()).toContain(SPAWN);
  });

  it("lets the first of two plays on the same cell win, and charges only it", () => {
    const game = setup();

    game.play();
    game.play({ playerId: RED });
    game.runtime.tick(0);

    expect(game.cellCount()).toBe(1);
    expect(game.stamina(BLUE).current).toBe(
      game.stamina(BLUE).maximum - game.costOf(START),
    );
    expect(game.stamina(RED).current).toBe(game.stamina(RED).maximum);
    expect(game.facts["card:play-rejected"]).toEqual([
      { playerId: RED, cardId: START, reason: "occupied-pending" },
    ]);
  });

  it("signs the cells with the team of the player, read from the world", () => {
    const game = setup();

    game.play({ playerId: RED });
    game.runtime.tick(0);

    expect(game.facts["card:played"]).toEqual([
      { playerId: RED, cardId: START },
    ]);
    expect(game.stamina(RED).current).toBeLessThan(game.stamina(RED).maximum);
    expect(game.stamina(BLUE).current).toBe(game.stamina(BLUE).maximum);
  });

  it("undoes the whole play when the phase fails", () => {
    const game = setup();
    game.runtime.addSystem({
      name: "test.fail",
      phase: SystemPhase.PreSimulation,
      after: [CARDS_SYSTEMS.commands],
      execute: () => {
        throw new Error("phase failed");
      },
    });

    game.play({ cardId: SPAWN, origin: { x: 4, y: 4 } });
    expect(() => game.runtime.tick(0)).toThrow("phase failed");

    // Ni cellule, ni débit, ni carte perdue, ni annonce.
    expect(game.cellCount()).toBe(0);
    expect(game.stamina().current).toBe(game.stamina().maximum);
    expect(game.hand()).toContain(SPAWN);
    expect(game.facts).toEqual({});
  });
});

describe("cards.commands — set-rules", () => {
  it("plays for free once costs are disabled, whatever the player owns", () => {
    const game = setup();
    game.stamina().current = 0;

    game.queue.enqueue({
      kind: "set-rules",
      rules: { staminaCostsDisabled: true },
    });
    game.runtime.tick(0);
    expect(game.world.resources.get(CardRulesResource)).toEqual({
      staminaCostsDisabled: true,
    });

    game.play();
    game.runtime.tick(0);

    expect(game.cellCount()).toBe(1);
    expect(game.stamina().current).toBe(0);
  });
});

describe("cards.commands — create-card", () => {
  const CELLS = [
    { x: 1, y: 1, familyId: "mushroom" },
    { x: 2, y: 1, familyId: "mushroom" },
  ];

  it("creates the card under an id it chooses and deals it to its author", () => {
    const game = setup([START]);

    game.queue.enqueue({ kind: "create-card", playerId: RED, cells: CELLS });
    game.runtime.tick(0);

    expect(game.hand(RED)).toEqual([START, "custom:1"]);
    expect(game.hand(BLUE)).toEqual([START]);
    expect(game.catalog.getCard("custom:1")?.pattern.getCells()).toHaveLength(
      CELLS.length,
    );
    expect(game.facts).toEqual({
      "card:created": [{ playerId: RED, cardId: "custom:1" }],
    });
  });

  it("numbers two cards created in the same frame one after the other", () => {
    const game = setup([START]);

    game.queue.enqueue({ kind: "create-card", playerId: BLUE, cells: CELLS });
    game.queue.enqueue({ kind: "create-card", playerId: RED, cells: CELLS });
    game.runtime.tick(0);

    expect(game.hand(BLUE)).toEqual([START, "custom:1"]);
    expect(game.hand(RED)).toEqual([START, "custom:2"]);
  });

  it.each([
    ["an empty drawing", [], BLUE],
    [
      "a cell outside the drawing grid",
      [{ x: CUSTOM_CARD_GRID_SIZE, y: 0, familyId: "mushroom" }],
      BLUE,
    ],
    [
      "a family closed to creation",
      [{ x: 0, y: 0, familyId: "fixture" }],
      BLUE,
    ],
    ["an unknown player", CELLS, "nobody"],
  ])(
    "refuses %s and leaves the catalog as it was",
    (_label, cells, playerId) => {
      const game = setup([START]);
      const before = game.catalog.cards.length;

      game.queue.enqueue({ kind: "create-card", playerId, cells });
      game.runtime.tick(0);

      expect(game.catalog.cards).toHaveLength(before);
      expect(game.hand(BLUE)).toEqual([START]);
      expect(game.facts["card:create-rejected"]).toHaveLength(1);
      expect(game.facts["card:created"]).toBeUndefined();
    },
  );
});
