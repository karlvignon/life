import { describe, expect, it } from "vitest";
import { parseCardCopyId } from "@/shared/content/cards/CardCopy";
import { CARD_POWERS } from "@/shared/content/cards/CardPower";
import { MUSHROOM_CELL_CARD } from "@/shared/content/cards/Mushroom/cell.card";
import { LOOT_CARDS } from "@/shared/content/cards/Loot/loot.cards";
import {
  MAXIMUM_PICKUPS,
  PICKUP_RESPAWN_CYCLES,
  type PickupKind,
  type PickupSite,
} from "@/shared/content/loots";
import { birthShapeForm } from "@/shared/content/birthShapes";
import type { GridKind } from "@/shared/content/map/grid";
import { gridShapeOf } from "@/shared/content/map/mapGrid";
import { NEUTRAL_PLAYER_ID } from "@/shared/content/players";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "@/shared/content/roster";
import {
  SPORE_GERMINATING_ORIGINS,
  sporeGerminationNeighborsOf,
} from "@/shared/content/spores";
import { NEUTRAL_TEAM_ID } from "@/shared/content/teams";
import { cellAt, dropSpore, gridOf, indexOf, removeCell } from "../board/board";
import { matchContent } from "../content";
import type { GameEngine } from "../engine";
import { lootPoolOf } from "../loots/loots";
import {
  BLUE_PLAYER,
  createTestEngine,
  RED_PLAYER,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
  surround,
  type TestMatchOptions,
} from "../Testing/fixtures";
import type { Command } from "../types";

const SPOT = { x: 3, y: 3 };
/** Tirages essayés là où le hasard pourrait cacher une erreur. */
const SEEDS = 20;
const RED = { playerId: RED_PLAYER, teamId: RED_TEAM_ID };
/** Familles dont un pouvoir peut se gagner. */
const FAMILIES = [...new Set(CARD_POWERS.flatMap((power) => power.familyIds))];
/** Une plante qui a de quoi gagner : son essence porte le nom de sa famille. */
const PLANT = { essenceId: FAMILIES[0]! };
const NOBODY = { playerId: NEUTRAL_PLAYER_ID, teamId: NEUTRAL_TEAM_ID };

/** Une partie dont la carte porte ces pickups. */
function withPickups(
  sites: ReadonlyArray<PickupSite>,
  options: TestMatchOptions = {},
  seed = 11,
): GameEngine {
  const engine = createTestEngine(options);
  engine.placeFixtures({
    spawns: [],
    sacredTrees: [],
    pickups: { sites, seed },
  });
  return engine;
}

const withPickup = (kind: PickupKind, options?: TestMatchOptions) =>
  withPickups([{ ...SPOT, kind }], options);

const pickupsOf = ({ state }: GameEngine) => [...state.loots.pickups.keys()];

/** Carte de loot dont celle-ci est un exemplaire. */
const modelOf = (cardId: string) => parseCardCopyId(cardId)?.modelId;

/** Cartes de loot qu'un joueur a en main. */
const wonBy = ({ state }: GameEngine, playerId = BLUE_PLAYER) =>
  state.players
    .get(playerId)!
    .hand.filter((id) => LOOT_CARDS.some((loot) => loot.id === modelOf(id)));

/** Le joueur a gagné une carte : dans sa main, plus dans son LootPool. */
function expectWon(engine: GameEngine, playerId = BLUE_PLAYER): string {
  const won = wonBy(engine, playerId);
  expect(won).toHaveLength(1);
  const left = lootPoolOf(engine.state.loots, playerId);
  expect(left).toHaveLength(LOOT_CARDS.length - 1);
  expect(left.map(({ cardId }) => cardId)).not.toContain(modelOf(won[0]!));
  return won[0]!;
}

/** Familles que la carte gagnée accepte. */
const familiesOf = ({ state }: GameEngine, cardId: string) =>
  matchContent(state).cards.getCard(cardId)!.graft!.power.familyIds;

function expectNothingWon(engine: GameEngine): void {
  for (const playerId of [BLUE_PLAYER, RED_PLAYER]) {
    expect(wonBy(engine, playerId)).toEqual([]);
    expect(lootPoolOf(engine.state.loots, playerId)).toHaveLength(
      LOOT_CARDS.length,
    );
  }
}

describe("a pickup to step on", () => {
  it("waits for a cell on its tile, even once surrounded", () => {
    const engine = withPickup("stepOn");
    surround(engine, SPOT.x, SPOT.y);

    const { touchedPickups } = stepWithoutCycle(engine);
    stepWithoutCycle(engine);

    expect(touchedPickups.size).toBe(1);
    expect(pickupsOf(engine)).toHaveLength(1);
    expectNothingWon(engine);
  });

  it("gives the player whose card lands on it a loot, and tells them alone", () => {
    const engine = withPickup("stepOn", {
      initialHand: [MUSHROOM_CELL_CARD.id],
      cardRules: { staminaCostsDisabled: true },
    });
    // De quoi semer : une plante du joueur qui porte une portée.
    spawnCells(engine, [
      {
        x: SPOT.x - 1,
        y: SPOT.y,
        behaviors: MUSHROOM_CELL_CARD.behaviors!.map(({ id }) => ({
          behaviorId: id,
          inheritanceRemaining: 0,
        })),
      },
    ]);
    const play: Command = {
      type: "playCard",
      playerId: BLUE_PLAYER,
      commandId: "c1",
      cardId: MUSHROOM_CELL_CARD.id,
      ...SPOT,
    };

    const { events, rejections, touchedPickups } = stepWithoutCycle(engine, [
      play,
    ]);

    expect(rejections).toEqual([]);
    const cardId = expectWon(engine);
    expect(events).toContainEqual({
      playerId: BLUE_PLAYER,
      type: "lootPicked",
      payload: { cardId, ...SPOT },
    });
    expect(pickupsOf(engine)).toEqual([]);
    expect(touchedPickups).toEqual(
      new Set([indexOf(engine.state.board, SPOT.x, SPOT.y)]),
    );
    expect(wonBy(engine, RED_PLAYER)).toEqual([]);

    // La carte gagnée ne se joue qu'une fois, sur une plante qui l'accepte.
    const { power } = matchContent(engine.state).cards.getCard(cardId)!.graft!;
    const other = { x: SPOT.x, y: SPOT.y + 1 };
    const [target] = spawnCells(engine, [
      { ...other, essenceId: power.familyIds[0]! },
    ]);
    const again = stepWithoutCycle(engine, [
      { ...play, ...other, cardId, commandId: "c2" },
    ]);
    expect(again.rejections).toEqual([]);
    expect(target!.behaviors.map(({ behaviorId }) => behaviorId)).toEqual([
      power.behavior.id,
    ]);
    expect(wonBy(engine)).toEqual([]);
  });

  it("is picked up by a cell born of the evolution", () => {
    const engine = withPickups([{ x: 2, y: 1, kind: "stepOn" }]);
    // Les parents de sa famille : le cycle fait naître une cellule en (2, 1).
    const shapeId = matchContent(engine.state).balance.getBirthShape(
      FAMILIES[0]!,
    )!;
    spawnCells(
      engine,
      birthShapeForm(shapeId, "square").offsets.map((offset) => ({
        x: 2 + offset.x,
        y: 1 + offset.y,
        ...PLANT,
      })),
    );

    stepOnce(engine);

    expect(cellAt(engine.state.board, 2, 1)?.origin).toBe("evolution");
    expectWon(engine);
  });

  it("is picked up by a plant that grows on a spore, on the same tile", () => {
    const engine = withPickup("stepOn");
    const [beside] = sporeGerminationNeighborsOf("square");
    dropSpore(engine.state.board, SPOT.x, SPOT.y, {
      playerId: BLUE_PLAYER,
      teamId: BLUE_TEAM_ID,
    });
    spawnCells(engine, [
      {
        x: SPOT.x - beside!.x,
        y: SPOT.y - beside!.y,
        origin: SPORE_GERMINATING_ORIGINS[0]!,
        ...PLANT,
      },
    ]);

    stepWithoutCycle(engine);

    expect(cellAt(engine.state.board, SPOT.x, SPOT.y)?.origin).toBe("spore");
    expectWon(engine);
  });

  it("is lost to a cell nobody owns", () => {
    const engine = withPickup("stepOn");
    spawnCells(engine, [{ ...SPOT, ...NOBODY }]);

    const { events } = stepWithoutCycle(engine);

    expect(events).toEqual([]);
    expect(pickupsOf(engine)).toEqual([]);
    expectNothingWon(engine);
  });

  it("is used up for nothing when the pool of the player has nothing to give", () => {
    const engine = withPickup("stepOn");
    engine.state.loots.pools.set(BLUE_PLAYER, []);
    spawnCells(engine, [{ ...SPOT, ...PLANT }]);

    const { events } = stepWithoutCycle(engine);

    expect(events).toEqual([]);
    expect(pickupsOf(engine)).toEqual([]);
    expect(wonBy(engine)).toEqual([]);
  });

  it.each(FAMILIES)(
    "gives a power of the family that lands on it: %s",
    (id) => {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const engine = withPickups([{ ...SPOT, kind: "stepOn" }], {}, seed);
        spawnCells(engine, [{ ...SPOT, essenceId: id }]);

        stepWithoutCycle(engine);

        expect(familiesOf(engine, expectWon(engine))).toContain(id);
      }
    },
  );

  it("counts a plant with an essence of its own in its family", () => {
    const engine = withPickup("stepOn");
    const { essences } = matchContent(engine.state);
    const { id, familyId } = essences.get("turning-mushroom");
    expect(familyId).not.toBe(id);
    spawnCells(engine, [{ ...SPOT, essenceId: id }]);

    stepWithoutCycle(engine);

    expect(familiesOf(engine, expectWon(engine))).toContain(familyId);
  });

  it("is lost to a family that has no power to win", () => {
    const engine = withPickup("stepOn");
    spawnCells(engine, [SPOT]);

    const { events } = stepWithoutCycle(engine);

    expect(events).toEqual([]);
    expect(pickupsOf(engine)).toEqual([]);
    expectNothingWon(engine);
  });
});

describe.each<GridKind>(["square", "hex"])(
  "a pickup to surround, on %s cells",
  (gridKind) => {
    const setup = () => withPickup("surround", { map: { gridKind } });

    it("goes to the player whose cells take every neighbour, at once", () => {
      const engine = setup();
      const plants = { ...RED, ...PLANT };
      const [last] = surround(engine, SPOT.x, SPOT.y, plants);
      removeCell(engine.state.board, last!);
      stepWithoutCycle(engine);
      expect(pickupsOf(engine)).toHaveLength(1);
      expectNothingWon(engine);

      surround(engine, SPOT.x, SPOT.y, plants);
      const { events } = stepWithoutCycle(engine);

      const cardId = expectWon(engine, RED_PLAYER);
      expect(events).toEqual([
        {
          playerId: RED_PLAYER,
          type: "lootPicked",
          payload: { cardId, ...SPOT },
        },
      ]);
      expect(wonBy(engine)).toEqual([]);
      expect(pickupsOf(engine)).toEqual([]);
      // La case, elle, reste vide.
      expect(cellAt(engine.state.board, SPOT.x, SPOT.y)).toBeUndefined();
    });

    it.each([
      ["another player", RED],
      ["nobody", NOBODY],
    ])("goes to nobody while a neighbour belongs to %s", (_, owner) => {
      const engine = setup();
      const grid = gridOf(engine.state.board);
      const beside = grid.translate(SPOT, grid.neighborOffsets[0]!);
      spawnCells(engine, [{ ...beside, ...owner }]);
      surround(engine, SPOT.x, SPOT.y);

      stepWithoutCycle(engine);

      expect(pickupsOf(engine)).toHaveLength(1);
      expectNothingWon(engine);
    });

    /** Un anneau : tant de cellules de chacune de ces familles. */
    function ring(counts: Readonly<Record<string, number>>, seed = 11) {
      const engine = withPickups(
        [{ ...SPOT, kind: "surround" }],
        { map: { gridKind } },
        seed,
      );
      const grid = gridOf(engine.state.board);
      const essenceIds = Object.entries(counts).flatMap(([id, count]) =>
        Array.from({ length: count }, () => id),
      );
      expect(essenceIds).toHaveLength(grid.neighborOffsets.length);
      spawnCells(
        engine,
        grid.neighborOffsets.map((offset, rank) => ({
          ...grid.translate(SPOT, offset),
          essenceId: essenceIds[rank]!,
        })),
      );
      return engine;
    }
    const around = gridShapeOf(gridKind).neighborOffsets.length;
    const half = around / 2;
    it.each(FAMILIES)(
      "gives a power of the family that leads: %s",
      (leader) => {
        const [b, c] = FAMILIES.filter((id) => id !== leader);
        // Une cellule d'avance, sans la majorité à elle seule.
        const counts = { [b!]: half - 1, [leader]: half, [c!]: 1 };
        for (let seed = 1; seed <= SEEDS; seed++) {
          const engine = ring(counts, seed);

          stepWithoutCycle(engine);

          expect(familiesOf(engine, expectWon(engine))).toContain(leader);
        }
      },
    );

    it("gives a power of any of the families that lead together", () => {
      const [a, b] = FAMILIES as [string, string];
      const won = new Set<string>();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const engine = ring({ [a]: half, [b]: half }, seed);
        stepWithoutCycle(engine);
        const ids = familiesOf(engine, expectWon(engine));
        expect(ids.some((id) => id === a || id === b)).toBe(true);
        for (const id of ids) won.add(id);
      }
      expect(won).toContain(a);
      expect(won).toContain(b);
    });

    it("is lost when the family that leads has nothing left, whatever the others have", () => {
      const [leader, other] = FAMILIES as [string, string];
      const engine = ring({ [leader]: half + 1, [other]: half - 1 });
      const { pools } = engine.state.loots;
      const left = lootPoolOf(engine.state.loots, BLUE_PLAYER).filter(
        ({ cardId }) => !familiesOf(engine, cardId).includes(leader),
      );
      expect(
        left.some(({ cardId }) => familiesOf(engine, cardId).includes(other)),
      ).toBe(true);
      pools.set(BLUE_PLAYER, left);

      const { events } = stepWithoutCycle(engine);

      expect(events).toEqual([]);
      expect(pickupsOf(engine)).toEqual([]);
      expect(wonBy(engine)).toEqual([]);
      expect(lootPoolOf(engine.state.loots, BLUE_PLAYER)).toEqual(left);
    });

    it("is destroyed by a cell that lands on it first, even if the ring closes with it", () => {
      const engine = setup();
      spawnCells(engine, [SPOT]);
      surround(engine, SPOT.x, SPOT.y);

      const { events } = stepWithoutCycle(engine);

      expect(events).toEqual([]);
      expect(pickupsOf(engine)).toEqual([]);
      expectNothingWon(engine);
    });
  },
);

describe("the return of pickups", () => {
  const SITES: ReadonlyArray<PickupSite> = [{ ...SPOT, kind: "stepOn" }];
  const cycles = (engine: GameEngine, count: number) => {
    for (let cycle = 0; cycle < count; cycle++) stepOnce(engine);
  };

  it("adds one every so many cycles, on a free tile that can be surrounded", () => {
    const engine = withPickups(SITES);
    const { board, clock } = engine.state;
    spawnCells(engine, [{ x: 1, y: 1 }]);

    cycles(engine, PICKUP_RESPAWN_CYCLES - 1);
    expect(pickupsOf(engine)).toHaveLength(1);

    const { touchedPickups } = stepOnce(engine);
    expect(clock.cycle).toBe(PICKUP_RESPAWN_CYCLES);
    expect(pickupsOf(engine)).toHaveLength(2);
    expect([...touchedPickups]).toEqual([pickupsOf(engine)[1]]);
    // Le temps arrêté sur ce cycle n'en ajoute pas d'autre.
    stepWithoutCycle(engine);
    expect(pickupsOf(engine)).toHaveLength(2);

    cycles(engine, PICKUP_RESPAWN_CYCLES * MAXIMUM_PICKUPS);
    expect(pickupsOf(engine)).toHaveLength(MAXIMUM_PICKUPS);
    for (const index of pickupsOf(engine)) {
      let neighbors = 0;
      gridOf(board).forEachNeighborIndex(index, () => (neighbors += 1));
      expect(neighbors).toBe(gridOf(board).neighborOffsets.length);
      expect(board.cells.has(index)).toBe(false);
    }
  });

  it("is the same for the same seed, and another for another", () => {
    const after = (seed: number) => {
      const engine = withPickups(SITES, { size: 20 }, seed);
      cycles(engine, PICKUP_RESPAWN_CYCLES * (MAXIMUM_PICKUPS - 1));
      return [...engine.state.loots.pickups];
    };

    expect(after(1)).toEqual(after(1));
    expect(after(1)).not.toEqual(after(2));
  });

  it("stops once no player has anything left to win", () => {
    const engine = withPickups(SITES);
    const { pools } = engine.state.loots;
    for (const playerId of [...pools.keys()]) pools.set(playerId, []);

    cycles(engine, PICKUP_RESPAWN_CYCLES);

    expect(pickupsOf(engine)).toHaveLength(1);
  });

  it("does not put one inside a ring, where it would be won outright", () => {
    // Une seule case peut être encerclée, et elle l'est déjà.
    const engine = withPickups([], { size: 3 });
    surround(engine, 1, 1);

    cycles(engine, PICKUP_RESPAWN_CYCLES);

    expect(pickupsOf(engine)).toEqual([]);
    expectNothingWon(engine);
  });

  it("never happens in a game that was launched without pickups", () => {
    const engine = createTestEngine();

    cycles(engine, PICKUP_RESPAWN_CYCLES);

    expect(pickupsOf(engine)).toEqual([]);
  });
});

describe("clearing the map", () => {
  it("brings back the pickups of the launch, and leaves hands and pools alone", () => {
    const site = { x: 5, y: 5, kind: "surround" as const };
    const engine = withPickups([{ ...SPOT, kind: "stepOn" }, site]);
    const atLaunch = [...engine.state.loots.pickups];
    spawnCells(engine, [{ ...SPOT, ...PLANT }]);
    stepWithoutCycle(engine);
    const cardId = expectWon(engine);
    engine.state.loots.pickups.set(0, { kind: "stepOn" });

    const { touchedPickups } = stepWithoutCycle(engine, [
      { type: "clearMap", playerId: BLUE_PLAYER, commandId: "clear" },
    ]);

    expect([...engine.state.loots.pickups]).toEqual(atLaunch);
    expect(touchedPickups).toContain(0);
    expect(expectWon(engine)).toBe(cardId);
  });
});
