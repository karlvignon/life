import { contentMessage } from "@/client/code/Core/I18n/Message";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GameClient } from "@/client/code/App/GameClient";
import { ModifierStoreResource } from "@/client/code/Attributes/main";
import {
  CardCatalogResource,
  CardCreatorResource,
  CardHandComponentType,
  CardSelectionResource,
  CardUiEvents,
  type CardId,
  type CardIntentMap,
} from "@/client/code/Cards/main";
import { isCardInHand } from "@/client/code/Cards/Utilities/CardHand";
import {
  CellGridResource,
  CellSpatialResource,
  GridPositionComponentType,
  LivingCellTag,
  OwnershipComponentType,
  ReproductionComponentType,
  VitalityComponentType,
} from "@/client/code/Core/Contracts/Cell.contract";
import { DevSettingsResource } from "@/client/code/Core/Contracts/DevSettings.contract";
import {
  PlayerIndexResource,
  StaminaComponentType,
} from "@/client/code/Core/Contracts/Player.contract";
import { SeasonStateResource } from "@/client/code/Core/Contracts/Season.contract";
import { SimulationStepResource } from "@/client/code/Core/Contracts/Simulation.contract";
import { WeatherSnapshotResource } from "@/client/code/Core/Contracts/Weather.contract";
import type { ComponentType } from "@/client/code/Core/ECS/ComponentType";
import { RecordingScheduler } from "@/client/code/Core/ECS/Testing/AccessRecorder";
import { World } from "@/client/code/Core/ECS/World";
import { UiLayersResource } from "@/client/code/Core/Runtime/ClientResources";
import { FakePlatform } from "@/client/code/Core/Runtime/FakePlatform";
import { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import {
  HoveredGridCellResource,
  MapCameraResource,
  MapDebugOverlaysResource,
  SeedRangeExtractionResource,
  MapExtractionResource,
  MapUiEvents,
  MapViewportResource,
  TileInfoExtractionResource,
  WaypointExtractionResource,
} from "@/client/code/Map/main";
import type { MapRenderUpdate } from "@/client/code/Map/Types/Render.type";
import type { GameCommand } from "@/client/code/Net/main";
import {
  BehaviorCatalogResource,
  BehaviorSetComponentType,
  EssenceRefComponentType,
} from "@/client/code/Plants/main";
import { PlayerUiEvents } from "@/client/code/Player/main";
import {
  DEFAULT_PLAYER_ID,
  THIRD_LOCAL_PLAYER_ID,
} from "@/client/code/Player/Types/PlayerUi.type";
import { WeatherUiEvents } from "@/client/code/Weather/main";
import {
  DEFAULT_FAMILY_BIRTH_SHAPE,
  layoutBirthShape,
} from "@/shared/content/birthShapes";
import {
  CARD_DEFINITIONS,
  DEFAULT_CARD_SEED_RANGE_VALUE,
} from "@/shared/content/cards/Card.catalog";
import { SELECTABLE_ESSENCE_FAMILY_IDS } from "@/shared/content/cards/CardCatalog";
import { CARD_COST, cellCost } from "@/shared/content/cards/CardCost";
import {
  CARD_POWERS,
  DUPLICATION_POWER,
  EXPLOSIVE_DAMAGE,
  POISON_DAMAGE,
  POISON_POWER,
  SILENCER_POWER,
} from "@/shared/content/cards/CardPower";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import { COLD_DAMAGE } from "@/shared/content/catalogs/builtinBehaviors";
import {
  FAMILY_LIFE,
  MUSHROOM_SPROUT_2_ESSENCE_ID,
} from "@/shared/content/essences";
import { SPROUT_2_RUNNER } from "@/shared/content/cards/EssenceBehaviors";
import { FIXTURE_SPAWN_CARD } from "@/shared/content/cards/Fixture/spawn.card";
import { MUSHROOM_SPROUT_2_CARD } from "@/shared/content/cards/Mushroom/mushroom-sprout-2.card";
import { TURNING_MUSHROOM_CARD } from "@/shared/content/cards/Mushroom/turning-mushroom.card";
import {
  declaredSeedRange,
  seedRangeBehavior,
} from "@/shared/content/cards/SeedRange";
import { NO_GROWTH_CYCLES } from "@/shared/content/growth";
import { BLUE_TEAM_COLOR, RED_TEAM_COLOR } from "@/shared/content/roster";
import {
  SIMULATION_TICK_MS,
  SIMULATION_TICK_RATE,
} from "@/shared/content/simulationSpeed";
import { gridOf, indexOf } from "@/server/src/engine/board/board";
import { waypointOf } from "@/server/src/engine/board/waypoints";
import type { PlayerSeed } from "@/server/src/engine/player/player";
import { computeSeasonalWeather } from "@/server/src/engine/weather/weather";
import { LocalSession, type LocalSessionOptions } from "../LocalSession";
import { SERVICE_COVERAGE } from "./serviceCoverage";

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

const CELL_SIZE = 16;
const GRID = { gridWidth: 20, gridHeight: 15 };
/** 320 × 240 px : la carte de 20 × 15 cases de 16 px remplit l'écran. */
const SCREEN = { width: 320, height: 240 };

type UiEventMap = CardIntentMap;

/** Réglages d'une partie de test : ceux du moteur, et ce qu'apporte le premier joueur. */
interface GameSetup extends NonNullable<LocalSessionOptions["match"]> {
  /** Stamina du premier joueur. */
  readonly player?: Pick<PlayerSeed, "initialStamina" | "maximumStamina">;
  /** Cartes que le premier joueur a créées avant la partie. */
  readonly customCards?: ReadonlyArray<CustomCardDraft>;
}

/** Comportement de portée de semis que la carte donne à ses cellules. */
/**
 * Donne au client la main que le serveur lui enverrait : la liste change,
 * et sa révision avec elle.
 */
function receiveHand(
  hand: { cardIds: ReadonlyArray<CardId>; revision: number },
  cardIds: ReadonlyArray<CardId>,
): void {
  hand.cardIds = Object.freeze([...cardIds]);
  hand.revision++;
}

function seedRangeIdOf(cardId: CardId): string {
  const card = CARD_DEFINITIONS.find(({ id }) => id === cardId)!;
  return seedRangeBehavior(declaredSeedRange(card.behaviors)!).id;
}
/** Une carte créée par un joueur porte toujours la portée par défaut. */
const CUSTOM_CARD_SEED_RANGE_ID = seedRangeBehavior(
  DEFAULT_CARD_SEED_RANGE_VALUE,
).id;

/** Toutes les cartes jouables : chaque test joue celle dont il a besoin. */
const FULL_HAND = CARD_DEFINITIONS.filter(({ familyId }) =>
  SELECTABLE_ESSENCE_FAMILY_IDS.includes(familyId),
).map(({ id }) => id);

/** Main qu'une partie donne à chaque joueur, sans réglage. */
const STARTING_HAND = CARD_DEFINITIONS.filter(
  ({ inStartingHand }) => inStartingHand,
).map(({ id }) => id);

/**
 * Main d'un joueur qui doit encore poser son spawn. Une partie lancée par le
 * lobby le pose pour lui : la carte n'est plus donnée, mais elle se joue
 * toujours.
 */
const OPENING_HAND = [FIXTURE_SPAWN_CARD.id, ...STARTING_HAND];

/** Ordonnanceurs des parties du test en cours, contrôlés à sa fin. */
const recordedSchedulers: RecordingScheduler[] = [];

// Chaque scénario vérifie au passage que les systèmes du client ne touchent
// que ce qu'ils déclarent en `reads` / `writes`.
afterEach(() => {
  const undeclared = recordedSchedulers
    .splice(0)
    .flatMap((scheduler) =>
      scheduler.recorder.undeclaredAccesses(scheduler, SERVICE_COVERAGE),
    );
  expect([...new Set(undeclared)]).toEqual([]);
});

/**
 * Une partie entière sans écran ni réseau : le client du joueur (entrées,
 * réplique, extractions) et le moteur du serveur, reliés par une session
 * locale. Le joueur incarne tout l'effectif.
 *
 * Le moteur n'avance que quand le test le demande : `act` et `advanceCycles`
 * font ses pas, `frame` ne fait tourner que le client.
 */
function createGame({ player, customCards, ...match }: GameSetup = {}) {
  const platform = new FakePlatform(SCREEN.width, SCREEN.height);
  const world = new World();
  const scheduler = new RecordingScheduler().attach(world);
  recordedSchedulers.push(scheduler);
  const session = new LocalSession({
    config: GRID,
    match: {
      // Horloge arrêtée et stamina figée : chaque test avance le temps
      // lui-même, à un cycle par pas.
      simulation: {
        initialSpeed: 0,
        minSpeed: 0,
        maxSpeed: SIMULATION_TICK_RATE,
      },
      // Main complète par défaut : un test sur la main fixe la sienne.
      initialHand: FULL_HAND,
      ...match,
      // Sans durée de pousse par défaut : un test qui la vérifie la fixe.
      gameData: {
        staminaRecoveryPerCycle: 0,
        growthCycles: NO_GROWTH_CYCLES,
        ...match.gameData,
      },
    },
    seeds: { [DEFAULT_PLAYER_ID]: { ...player, cards: customCards } },
  });
  const client = new GameClient(
    platform,
    {},
    session,
    new GameRuntime(world, scheduler),
  );
  // La première frame reçoit la partie telle qu'elle commence.
  client.frame(0);
  const events = CardUiEvents.of(world);

  const game = {
    platform,
    client,
    session,
    world,
    events,
    /** Une frame du client ; le moteur n'avance pas. */
    frame(dtMs = 0): void {
      // La session ne voit pas passer ce temps : le moteur reste où il est.
      client.frame(0);
      if (dtMs > 0) client.runtime.tick(dtMs);
    },
    /**
     * Ce que le joueur vient de demander part vers le moteur, le moteur fait
     * un pas, et le client en reçoit le résultat.
     */
    act(): void {
      client.frame(0);
      session.step();
      client.frame(0);
    },
    /** Commande de réglage, comme l'envoient les outils de dev. */
    command(command: GameCommand): void {
      session.send(command);
      game.act();
    },
    /** Avance la simulation d'exactement `count` cycles, un par pas. */
    advanceCycles(count: number): void {
      const { clock } = session.engine.state;
      const target = clock.cycle + count;
      // Les demandes en attente partent avant le premier cycle.
      client.frame(0);
      if (count === 0) return;
      // Une vitesse demandée vaut au pas suivant.
      session.send({ kind: "set-speed", stepsPerSecond: SIMULATION_TICK_RATE });
      session.step();
      for (let cycle = 1; cycle <= count; cycle++) {
        if (cycle === count) {
          session.send({ kind: "set-speed", stepsPerSecond: 0 });
        }
        session.step();
        client.frame(0);
      }
      expect(clock.cycle).toBe(target);
    },
    selectCard(cardId: CardId): void {
      events.emit("card:select", { cardId });
      client.frame(0);
    },
    selectPlayer(playerId: string): void {
      PlayerUiEvents.of(world).emit("player:select", { playerId });
      client.frame(0);
    },
    /** Clique au centre d'une case de grille (grille non décalée). */
    clickCell(x: number, y: number): void {
      platform.press(
        x * CELL_SIZE + CELL_SIZE / 2,
        y * CELL_SIZE + CELL_SIZE / 2,
      );
      game.act();
    },
    /** Clic droit au centre d'une case : pose, déplace ou retire le waypoint. */
    rightClickCell(x: number, y: number): void {
      platform.press(
        x * CELL_SIZE + CELL_SIZE / 2,
        y * CELL_SIZE + CELL_SIZE / 2,
        2,
      );
      game.act();
    },
    /** Le waypoint que le client montre au joueur qui tient la souris. */
    shownWaypoint() {
      return world.resources.get(WaypointExtractionResource).marker;
    },
    /** La case du waypoint de ce joueur, d'après le serveur. */
    serverWaypoint(playerId: string = DEFAULT_PLAYER_ID) {
      return waypointOf(session.engine.state.board, playerId)?.index;
    },
    hoverCell(x: number, y: number): void {
      platform.pointer = {
        x: x * CELL_SIZE + CELL_SIZE / 2,
        y: y * CELL_SIZE + CELL_SIZE / 2,
      };
      client.frame(0);
    },
    cellAt(x: number, y: number) {
      const entity = world.resources
        .get(CellSpatialResource)
        .getAt(x, y, world.resources.get(CellGridResource).width);
      if (entity === undefined) return null;
      return {
        essenceId: world.requireComponent(entity, EssenceRefComponentType)
          .essenceId,
        ...world.requireComponent(entity, OwnershipComponentType),
      };
    },
    /** Comportements portés par la cellule d'une case, [] si elle est vide. */
    behaviorIdsAt(x: number, y: number): ReadonlyArray<string> {
      const entity = world.resources
        .get(CellSpatialResource)
        .getAt(x, y, world.resources.get(CellGridResource).width);
      return entity === undefined
        ? []
        : world
            .requireComponent(entity, BehaviorSetComponentType)
            .behaviors.map(({ behaviorId }) => behaviorId);
    },
    cellCount(): number {
      return world.resources.get(CellSpatialResource).size;
    },
    hand(playerId: string = DEFAULT_PLAYER_ID) {
      const entity = world.resources.get(PlayerIndexResource).get(playerId)!;
      return world.requireComponent(entity, CardHandComponentType);
    },
    /** Carte de cet id si le joueur l'a en main, résolue par le catalogue. */
    cardInHand(cardId: CardId, playerId: string = DEFAULT_PLAYER_ID) {
      return isCardInHand(game.hand(playerId), cardId)
        ? world.resources.get(CardCatalogResource).getCard(cardId)
        : undefined;
    },
    selectedCardId(): CardId | null {
      return world.resources.get(CardSelectionResource).getSelectedCardId();
    },
    /** Coût calculé de la carte, tel que le catalogue de la partie le donne. */
    costOf(cardId: CardId): number {
      return world.resources.get(CardCatalogResource).getCard(cardId)!
        .staminaCost;
    },
    stamina(playerId: string = DEFAULT_PLAYER_ID): number {
      const entity = world.resources.get(PlayerIndexResource).get(playerId)!;
      return world.requireComponent(entity, StaminaComponentType).current;
    },
    /** Empreinte triée de toutes les cellules vivantes. */
    snapshot(): string[] {
      return [
        ...world.query(
          LivingCellTag,
          GridPositionComponentType,
          EssenceRefComponentType,
          VitalityComponentType,
        ),
      ]
        .map(
          ([, , position, essence, vitality]) =>
            `${position.x},${position.y}:${essence.essenceId}:${vitality.life}`,
        )
        .sort();
    },
  };
  return game;
}

describe("a whole game without a renderer", () => {
  it("places the selected card where the player clicks and spends its stamina", () => {
    const game = createGame();
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);

    expect(game.cellAt(5, 5)).toEqual({
      essenceId: "mushroom",
      playerId: DEFAULT_PLAYER_ID,
      teamId: "blue",
    });
    expect(game.cellCount()).toBe(1);
    expect(game.costOf("mushroom:start")).toBe(cellCost("mushroom"));
    expect(game.stamina()).toBe(100 - game.costOf("mushroom:start"));
  });

  it("ignores a click while no card is selected", () => {
    const game = createGame();
    game.clickCell(5, 5);
    expect(game.cellCount()).toBe(0);
    expect(game.stamina()).toBe(100);
  });

  it("only seeds inside the seed range opened by a blind start", () => {
    const game = createGame();
    game.selectCard("mushroom:cell");
    game.clickCell(5, 5);
    expect(game.cellCount()).toBe(0);
    expect(game.stamina()).toBe(100);

    // La carte START se pose à l'aveugle et ouvre une portée de 4 cases.
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    game.selectCard("mushroom:cell");
    game.clickCell(9, 9);
    game.clickCell(10, 5);

    expect(game.cellAt(9, 9)).not.toBeNull();
    expect(game.cellAt(10, 5)).toBeNull();
    expect(game.stamina()).toBe(
      100 - game.costOf("mushroom:start") - game.costOf("mushroom:cell"),
    );
  });

  it("keeps each team inside its own seed range", () => {
    const game = createGame();
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);

    game.selectPlayer(THIRD_LOCAL_PLAYER_ID);
    game.selectCard("mushroom:cell");
    game.clickCell(6, 5);
    expect(game.cellAt(6, 5)).toBeNull();

    game.selectCard("mushroom:start");
    game.clickCell(15, 10);
    game.selectCard("mushroom:cell");
    game.clickCell(14, 10);

    expect(game.cellAt(15, 10)).toMatchObject({
      playerId: THIRD_LOCAL_PLAYER_ID,
      teamId: "red",
    });
    expect(game.cellAt(14, 10)).toMatchObject({ teamId: "red" });
    expect(game.stamina(THIRD_LOCAL_PLAYER_ID)).toBe(
      100 - game.costOf("mushroom:start") - game.costOf("mushroom:cell"),
    );
    expect(game.stamina(DEFAULT_PLAYER_ID)).toBe(
      100 - game.costOf("mushroom:start"),
    );
  });

  it("rejects a card the player cannot afford, unless costs are disabled", () => {
    // Juste assez pour la carte START, pas pour la croix qui suit.
    const game = createGame({
      player: { initialStamina: 2 * cellCost("tree") },
    });
    const afterStart = 2 * cellCost("tree") - game.costOf("tree:start");
    expect(game.costOf("tree:five-cell-cross")).toBeGreaterThan(afterStart);
    game.selectCard("tree:start");
    game.clickCell(5, 5);
    expect(game.stamina()).toBe(afterStart);

    game.selectCard("tree:five-cell-cross");
    game.clickCell(6, 6);
    expect(game.cellCount()).toBe(1);
    expect(game.stamina()).toBe(afterStart);

    game.command({ kind: "set-rules", rules: { staminaCostsDisabled: true } });
    game.clickCell(6, 6);
    expect(game.cellCount()).toBe(6);
    expect(game.stamina()).toBe(afterStart);
  });

  it("recovers stamina with each cycle, up to the maximum", () => {
    const perCycle = 10;
    const initial = 50;
    const maximum = 100;
    const game = createGame({
      gameData: { staminaRecoveryPerCycle: perCycle },
      player: { initialStamina: initial, maximumStamina: maximum },
    });
    // Simulation en pause : le temps qui passe ne rend rien.
    game.frame(60_000);
    expect(game.stamina()).toBe(initial);
    game.advanceCycles(1);
    expect(game.stamina()).toBe(initial + perCycle);
    game.advanceCycles(maximum / perCycle);
    expect(game.stamina()).toBe(maximum);
  });

  it("rotates the pattern with the rotate key before placing it", () => {
    const game = createGame();
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);

    game.selectCard("mushroom:horizontal-line");
    game.platform.pressKey("KeyR");
    game.clickCell(7, 4);

    expect(game.cellAt(7, 4)).not.toBeNull();
    expect(game.cellAt(7, 5)).not.toBeNull();
    expect(game.cellAt(7, 6)).not.toBeNull();
    expect(game.cellAt(8, 4)).toBeNull();
    expect(game.cellCount()).toBe(4);
  });

  it("neither places nor hovers when the pointer is over a UI panel", () => {
    const game = createGame();
    const panel = { parent: null };
    game.world.resources.get(UiLayersResource).add(panel);
    game.selectCard("mushroom:start");

    game.platform.pointerTarget = panel;
    game.clickCell(5, 5);
    expect(game.cellCount()).toBe(0);
    expect(game.world.resources.get(HoveredGridCellResource).position).toBe(
      null,
    );

    game.platform.pointerTarget = null;
    game.clickCell(5, 5);
    expect(game.cellCount()).toBe(1);
    expect(game.world.resources.get(HoveredGridCellResource).position).toEqual({
      x: 5,
      y: 5,
    });
  });

  it("previews the selected card on the hovered cell", () => {
    const game = createGame();
    game.selectCard("mushroom:horizontal-line");
    game.hoverCell(3, 2);

    const preview = game.world.resources
      .get(CardSelectionResource)
      .getPlacementPreview();
    expect(preview?.cells.map(({ x, y }) => ({ x, y }))).toEqual([
      { x: 3, y: 2 },
      { x: 4, y: 2 },
      { x: 5, y: 2 },
    ]);

    game.platform.pointer = null;
    game.frame();
    expect(
      game.world.resources.get(CardSelectionResource).getPlacementPreview(),
    ).toBeNull();
  });

  it("clears the map, its modifiers and the card selection", () => {
    const game = createGame();
    game.selectCard("tree:start");
    game.clickCell(5, 5);
    game.selectCard("tree:cell");
    game.clickCell(7, 5);
    game.advanceCycles(1);
    const modifiers = game.world.resources.get(ModifierStoreResource);
    expect(modifiers.getAt(8, 5)).toHaveLength(1);

    MapUiEvents.of(game.world).emit("map:clear", undefined);
    game.act();

    expect(game.cellCount()).toBe(0);
    expect(modifiers.getAt(8, 5)).toHaveLength(0);
    expect(
      game.world.resources.get(CardSelectionResource).getSelectedCardId(),
    ).toBeNull();
  });

  it("keeps the map intact whatever the screen size and keeps clicks aligned", () => {
    const game = createGame();
    game.selectCard("mushroom:start");

    // 250 × 170 px : la carte reste centrée et déborde de 35 px par côté.
    game.platform.resize(250, 170);
    game.frame();
    game.platform.press(-35 + 5 * CELL_SIZE + 1, -35 + 4 * CELL_SIZE + 1);
    game.act();
    expect(game.cellAt(5, 4)).not.toBeNull();
    const cellCount = game.cellCount();

    // 100 × 60 px : la case (5, 4) sort de l'écran mais reste dans le modèle.
    game.platform.resize(100, 60);
    game.frame();
    const grid = game.world.resources.get(CellGridResource);
    expect([grid.width, grid.height]).toEqual([20, 15]);
    expect(game.cellCount()).toBe(cellCount);
    expect(game.cellAt(5, 4)).not.toBeNull();

    const extraction = game.world.resources.get(MapExtractionResource);
    expect([extraction.gridWidth, extraction.gridHeight]).toEqual([20, 15]);
  });

  it("pans and zooms the camera without touching the map", () => {
    const game = createGame();
    const viewport = game.world.resources.get(MapViewportResource);
    const camera = game.world.resources.get(MapCameraResource);
    const hovered = game.world.resources.get(HoveredGridCellResource);
    const center = { x: SCREEN.width / 2, y: SCREEN.height / 2 };
    game.selectCard("mushroom:start");
    game.clickCell(5, 4);
    const cellCount = game.cellCount();
    expect(camera).toEqual({ centerX: 10, centerY: 7.5, zoom: 1 });

    // 600 px/s pendant 100 ms : 60 px, soit 3,75 cases de 16 px.
    game.platform.holdKeys("ArrowRight");
    game.frame(100);
    game.platform.releaseKeys();
    expect(camera).toEqual({ centerX: 13.75, centerY: 7.5, zoom: 1 });
    expect(viewport).toMatchObject({ scale: 1, originX: -60, originY: 0 });
    game.platform.pointer = center;
    game.frame();
    expect(hovered.position).toEqual({ x: 13, y: 7 });

    // Maj + flèche zoome autour du centre de l'écran, sans déplacer la vue.
    game.platform.holdKeys("ShiftLeft", "ArrowUp");
    game.frame(1_000);
    expect(camera).toEqual({ centerX: 13.75, centerY: 7.5, zoom: 2 });
    expect(viewport).toMatchObject({ scale: 2, originX: -280, originY: -120 });
    expect(hovered.position).toEqual({ x: 13, y: 7 });
    game.platform.pointer = { x: 0, y: 0 };
    game.frame();
    expect(hovered.position).toEqual({ x: 8, y: 3 });

    game.frame(10_000);
    expect(camera.zoom).toBe(4);
    game.platform.releaseKeys("ArrowUp");
    game.platform.holdKeys("ArrowDown");
    game.frame(10_000);
    expect(camera.zoom).toBe(0.25);

    // Le point visé ne sort jamais de la carte.
    game.platform.releaseKeys();
    game.platform.holdKeys("ArrowLeft", "ArrowUp");
    game.frame(10_000);
    expect(camera).toMatchObject({ centerX: 0, centerY: 0 });
    game.platform.releaseKeys();
    game.platform.holdKeys("ArrowRight", "ArrowDown");
    game.frame(10_000);
    expect(camera).toMatchObject({ centerX: 20, centerY: 15 });

    expect(game.cellCount()).toBe(cellCount);
    expect(game.cellAt(5, 4)).not.toBeNull();
  });

  it("describes the hovered cell and the modifiers applied to it", () => {
    const game = createGame();
    game.selectCard("tree:start");
    game.clickCell(5, 5);
    game.selectCard("tree:cell");
    game.clickCell(7, 5);
    game.advanceCycles(1);
    const tileInfo = game.world.resources.get(TileInfoExtractionResource);

    game.hoverCell(8, 5);
    expect(tileInfo.view).toEqual({
      x: 8,
      y: 5,
      cell: null,
      pickup: null,
      modifiers: [
        {
          // Posée tant que l'arbre vit : un nom, pas d'échéance.
          name: {
            content: expect.any(String),
            fallback: expect.any(String),
          },
          attribute: "degrees",
          operation: "add",
          value: -2,
          sourceName: contentMessage("essences.tree.name", "Tree"),
          sourceX: 7,
          sourceY: 5,
          remainingCycles: null,
        },
      ],
    });

    game.hoverCell(7, 5);
    expect(tileInfo.view).toMatchObject({
      x: 7,
      y: 5,
      cell: {
        essenceName: contentMessage("essences.tree.name", "Tree"),
        playerId: DEFAULT_PLAYER_ID,
      },
    });

    // Une case diagonale n'est pas dans l'aura orthogonale de l'arbre.
    game.hoverCell(8, 6);
    expect(tileInfo.view).toEqual({
      x: 8,
      y: 6,
      cell: null,
      pickup: null,
      modifiers: [],
    });

    const revision = tileInfo.revision;
    game.frame();
    expect(tileInfo.revision).toBe(revision);

    game.platform.pointer = null;
    game.frame();
    expect(tileInfo.view).toBeNull();
  });

  it("always extracts the seed range of the selected team", () => {
    const game = createGame();
    const seedRange = game.world.resources.get(SeedRangeExtractionResource);
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    game.frame();
    // Carré de rayon 4 autour de (5,5), moins la case occupée.
    expect(seedRange.snapshot.freeCells).toHaveLength(9 * 9 - 1);

    game.selectPlayer(THIRD_LOCAL_PLAYER_ID);
    expect(seedRange.snapshot.freeCells).toHaveLength(0);
  });

  it("extracts the reproductibility overlay only when enabled", () => {
    const game = createGame();
    const overlays = game.world.resources.get(MapDebugOverlaysResource);
    const settings = game.world.resources.get(DevSettingsResource);
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    expect(overlays.reproductibility).toBeNull();

    settings.reproductibilityMapEnabled = true;
    game.frame();
    expect(overlays.reproductibility?.livingCells).toEqual([
      { x: 5, y: 5, score: expect.any(Number) },
    ]);

    settings.reproductibilityMapEnabled = false;
    game.frame();
    expect(overlays.reproductibility).toBeNull();
  });

  it("moves seasons and weather forward with the simulation clock", () => {
    const game = createGame({ season: { seasonDurationInCycles: 2 } });
    const season = game.world.resources.get(SeasonStateResource);
    expect(season.transition.currentSeason.name).toBe("Spring");
    expect(game.world.resources.get(WeatherSnapshotResource).cycle).toBe(0);

    game.advanceCycles(1);
    expect(season.transition).toMatchObject({ currentCycle: 1, progress: 0.5 });

    game.advanceCycles(1);
    expect(season.transition.currentSeason.name).toBe("Summer");
    expect(game.world.resources.get(WeatherSnapshotResource)).toEqual({
      cycle: 2,
      season: "Summer",
      ...computeSeasonalWeather(season.transition),
    });
  });

  it("masks seasonal weather with the debug override, then resumes it", () => {
    const game = createGame({ season: { seasonDurationInCycles: 2 } });
    const intents = WeatherUiEvents.of(game.world);
    const season = game.world.resources.get(SeasonStateResource);
    const weather = () => game.world.resources.get(WeatherSnapshotResource);

    intents.emit("weather:override", {
      override: { enabled: true, windStrength: 7, degrees: 33 },
    });
    game.advanceCycles(3);
    expect(weather()).toEqual({
      cycle: 3,
      season: "Summer",
      windStrength: 7,
      degrees: 33,
    });

    intents.emit("weather:override", {
      override: { enabled: false, windStrength: 7, degrees: 33 },
    });
    game.act();
    expect(weather()).toEqual({
      cycle: 3,
      season: "Summer",
      ...computeSeasonalWeather(season.transition),
    });
  });

  it("gives the same world whether the frames of the client are short or long", () => {
    let placedCells = 0;
    const cycleOf = (game: ReturnType<typeof createGame>) =>
      game.world.resources.get(SimulationStepResource).cycle;
    /** Laisse passer le temps réel, frame par frame, jusqu'au cycle 6. */
    function play(frameMs: number): string[] {
      const game = createGame();
      game.selectCard("flora:start");
      game.clickCell(8, 6);
      game.selectCard("flora:flora-birth");
      game.clickCell(9, 5);
      placedCells = game.cellCount();
      // Quatre cycles par seconde : un cycle tous les cinq pas du moteur.
      game.command({ kind: "set-speed", stepsPerSecond: 4 });
      for (let frame = 0; cycleOf(game) < 6 && frame < 1_000; frame++) {
        game.client.frame(frameMs);
      }
      expect(cycleOf(game)).toBe(6);
      return game.snapshot();
    }

    // Une frame par pas du moteur.
    const reference = play(SIMULATION_TICK_MS);
    expect(reference.length).toBeGreaterThan(placedCells);
    // Deux pas et demi par frame, puis cinq.
    expect(play(2.5 * SIMULATION_TICK_MS)).toEqual(reference);
    expect(play(5 * SIMULATION_TICK_MS)).toEqual(reference);
    expect(play(SIMULATION_TICK_MS)).toEqual(reference);
  });

  it("births the empty cell of the flora birth pattern on the next cycle", () => {
    const { birth, parents } = layoutBirthShape(
      DEFAULT_FAMILY_BIRTH_SHAPE.flora,
      "square",
    );
    const game = createGame();
    game.selectCard("flora:start");
    game.clickCell(8, 6);
    game.selectCard("flora:flora-birth");
    game.clickCell(9, 5);
    expect(game.cellCount()).toBe(1 + parents.length);
    expect(game.cellAt(9 + birth.x, 5 + birth.y)).toBeNull();
    expect(game.costOf("flora:flora-birth")).toBe(
      parents.length * cellCost("flora"),
    );
    expect(game.stamina()).toBe(
      100 - game.costOf("flora:start") - game.costOf("flora:flora-birth"),
    );

    game.advanceCycles(1);
    expect(game.cellAt(9 + birth.x, 5 + birth.y)).toMatchObject({
      essenceId: "flora",
    });
  });

  it("starts a game with the birth shapes given at launch", () => {
    const { birth, parents } = layoutBirthShape("cross", "square");
    const game = createGame({ gameData: { birthShapes: { flora: "cross" } } });
    game.selectCard("flora:start");
    game.clickCell(8, 6);
    game.selectCard("flora:flora-birth");
    game.clickCell(9, 5);
    expect(game.cellCount()).toBe(1 + parents.length);

    game.advanceCycles(1);
    expect(game.cellAt(9 + birth.x, 5 + birth.y)).toMatchObject({
      essenceId: "flora",
    });
  });

  it("plays the birth card and applies the birth rule of the launch shape", () => {
    for (const shapeId of ["cross", "diagonal"] as const) {
      const { birth, parents } = layoutBirthShape(shapeId, "square");
      const game = createGame({
        gameData: { birthShapes: { flora: shapeId } },
      });
      game.selectCard("flora:start");
      game.clickCell(8, 6);

      // La carte pose les parents de la forme de la partie.
      game.selectCard("flora:flora-birth");
      game.clickCell(9, 5);
      expect(game.cellCount()).toBe(1 + parents.length);
      for (const parent of parents) {
        expect(game.cellAt(9 + parent.x, 5 + parent.y)).not.toBeNull();
      }

      game.advanceCycles(1);
      expect(game.cellAt(9 + birth.x, 5 + birth.y)).toMatchObject({
        essenceId: "flora",
      });
    }
  });

  it("lets a pattern of another shape give birth to nothing", () => {
    // Sous « cross », la diagonale posée case par case ne fait rien naître.
    const diagonal = layoutBirthShape("diagonal", "square");
    const game = createGame({ gameData: { birthShapes: { flora: "cross" } } });
    game.selectCard("flora:start");
    game.clickCell(8, 6);
    game.selectCard("flora:cell");
    for (const parent of diagonal.parents) {
      game.clickCell(9 + parent.x, 5 + parent.y);
    }
    expect(game.cellCount()).toBe(1 + diagonal.parents.length);

    game.advanceCycles(1);
    expect(game.cellAt(9 + diagonal.birth.x, 5 + diagonal.birth.y)).toBeNull();
  });

  it("plays a card created by a player, with one essence per cell", () => {
    // Trois poses dans ce test : aucune carte ne coûte plus que le maximum.
    const budget = 3 * CARD_COST.maximum;
    const game = createGame({
      player: { maximumStamina: budget },
      initialHand: ["mushroom:start", "custom:sprout-line"],
      customCards: [
        {
          id: "custom:sprout-line",
          label: "Sprout line",
          // Dessinée au milieu de la grille de création : recadrée à la pose.
          cells: [
            { x: 1, y: 2, familyId: "mushroom" },
            {
              x: 2,
              y: 2,
              familyId: "mushroom",
              essenceId: "mushroom-sprout",
            },
            {
              x: 3,
              y: 2,
              familyId: "mushroom",
              essenceId: "mushroom-sprout",
            },
          ],
        },
      ],
    });
    const cost = 3 * cellCost("mushroom") + CARD_COST.assignedEssence;
    expect(game.costOf("custom:sprout-line")).toBe(cost);

    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    game.selectCard("custom:sprout-line");
    game.clickCell(6, 6);

    expect(game.cellAt(6, 6)).toMatchObject({ essenceId: "mushroom" });
    expect(game.cellAt(7, 6)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.cellAt(8, 6)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.cellCount()).toBe(4);
    expect(game.stamina()).toBe(budget - game.costOf("mushroom:start") - cost);

    // Tournée d'un quart de tour, chaque case garde son essence.
    game.platform.pressKey("KeyR");
    game.clickCell(3, 2);
    expect(game.cellAt(3, 2)).toMatchObject({ essenceId: "mushroom" });
    expect(game.cellAt(3, 3)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.cellAt(3, 4)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.cellCount()).toBe(7);
  });

  it("grows a turning mushroom along the sequence its card declares", () => {
    const sequence = TURNING_MUSHROOM_CARD.behaviors.flatMap((behavior) =>
      behavior.kind === "cell.relative-sequence" ? behavior.offsets : [],
    );
    expect(sequence.length).toBeGreaterThan(0);
    const game = createGame();
    game.selectCard("mushroom:start");
    game.clickCell(2, 2);
    game.selectCard(TURNING_MUSHROOM_CARD.id);
    game.clickCell(5, 2);
    expect(game.cellCount()).toBe(2);

    // Chaque naissance part de la précédente ; au bout de la suite, elle
    // recommence.
    let head = { x: 5, y: 2 };
    for (let step = 0; step < sequence.length + 2; step++) {
      const offset = sequence[step % sequence.length];
      head = { x: head.x + offset.x, y: head.y + offset.y };
      expect(game.cellAt(head.x, head.y)).toBeNull();

      game.advanceCycles(1);

      expect(game.cellAt(head.x, head.y)).toMatchObject({
        essenceId: "turning-mushroom",
      });
      expect(game.cellCount()).toBe(step + 3);
    }
  });

  /** Une carte dont chaque cellule a sa famille, son essence ou son pouvoir. */
  const MIXED_CARD_GAME: GameSetup = {
    initialHand: ["mushroom:start", "custom:mixed"],
    customCards: [
      {
        id: "custom:mixed",
        label: "Mixed",
        cells: [
          { x: 0, y: 0, familyId: "mushroom" },
          { x: 1, y: 0, familyId: "flora", powerIds: [POISON_POWER.id] },
          { x: 2, y: 0, familyId: "tree" },
          { x: 3, y: 0, familyId: "mushroom", essenceId: "mushroom-sprout" },
        ],
      },
    ],
  };

  it("plays a created card whose cells each have their family, essence and powers", () => {
    const game = createGame(MIXED_CARD_GAME);
    // Les essences de famille sont gratuites, quelle que soit la famille.
    const cost =
      2 * cellCost("mushroom") +
      cellCost("flora") +
      cellCost("tree") +
      CARD_COST.assignedEssence +
      CARD_COST.power;
    expect(game.costOf("custom:mixed")).toBe(cost);
    expect(game.cardInHand("custom:mixed")).toMatchObject({
      // La carte prend la famille de sa première cellule.
      familyId: "mushroom",
      // Le motif de la carte marque la cellule qui porte le pouvoir.
      patternAnnotations: [{ x: 1, y: 0, label: POISON_POWER.glyph }],
    });
    expect(game.cardInHand("custom:mixed")?.rulesText).toContain(
      POISON_POWER.label,
    );

    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    game.selectCard("custom:mixed");
    game.clickCell(6, 6);

    expect(game.cellAt(6, 6)).toMatchObject({ essenceId: "mushroom" });
    expect(game.cellAt(7, 6)).toMatchObject({ essenceId: "flora" });
    expect(game.cellAt(8, 6)).toMatchObject({ essenceId: "tree" });
    expect(game.cellAt(9, 6)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.stamina()).toBe(100 - game.costOf("mushroom:start") - cost);

    // Seule la fleur porte le poison ; toutes gardent la portée de la carte.
    const poisonId = POISON_POWER.behavior.id;
    expect(game.behaviorIdsAt(7, 6)).toEqual([
      CUSTOM_CARD_SEED_RANGE_ID,
      poisonId,
    ]);
    for (const x of [6, 8, 9]) {
      expect(game.behaviorIdsAt(x, 6)).toEqual([CUSTOM_CARD_SEED_RANGE_ID]);
    }
  });

  it("keeps the powers on their own cells when the card is rotated", () => {
    const game = createGame(MIXED_CARD_GAME);
    const poisonId = POISON_POWER.behavior.id;

    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    game.selectCard("custom:mixed");
    game.platform.pressKey("KeyR");
    game.clickCell(3, 2);

    // Un quart de tour : la ligne devient une colonne, dans le même ordre.
    expect(game.cellAt(3, 2)).toMatchObject({ essenceId: "mushroom" });
    expect(game.cellAt(3, 3)).toMatchObject({ essenceId: "flora" });
    expect(game.cellAt(3, 4)).toMatchObject({ essenceId: "tree" });
    expect(game.cellAt(3, 5)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.behaviorIdsAt(3, 3)).toContain(poisonId);
    for (const y of [2, 4, 5]) {
      expect(game.behaviorIdsAt(3, y)).not.toContain(poisonId);
    }
  });

  it("plays the toxic bloom of the starting hand, each flower with its own powers", () => {
    const game = createGame({ initialHand: OPENING_HAND });
    const duplication = DUPLICATION_POWER.behavior.id;
    const poison = POISON_POWER.behavior.id;
    const seedRange = seedRangeIdOf("flora:toxic-bloom");

    // La Spawn pose sa cellule en (6, 6) et ouvre la portée de semis.
    game.selectCard("fixture:spawn");
    game.clickCell(5, 5);
    game.selectCard("flora:toxic-bloom");
    game.clickCell(7, 6);

    // Grille 3×3 posée depuis (7, 6) : rangée en y = 7, fleur seule en y = 8.
    for (const x of [7, 8, 9]) {
      expect(game.cellAt(x, 6)).toBeNull();
      expect(game.cellAt(x, 7)).toMatchObject({ essenceId: "flora" });
      expect(game.behaviorIdsAt(x, 7)).toEqual([
        seedRange,
        duplication,
        poison,
      ]);
    }
    expect(game.cellAt(8, 8)).toMatchObject({ essenceId: "flora" });
    expect(game.behaviorIdsAt(8, 8)).toEqual([seedRange, poison]);
    expect(game.cellAt(7, 8)).toBeNull();
    expect(game.cellAt(9, 8)).toBeNull();

    // Contrairement à la Spawn, elle reste en main une fois posée.
    expect(isCardInHand(game.hand(), "flora:toxic-bloom")).toBe(true);
    expect(game.stamina()).toBe(
      100 - game.costOf("fixture:spawn") - game.costOf("flora:toxic-bloom"),
    );
  });

  it("knows every card power from the start, for cards created later", () => {
    const game = createGame();
    const behaviors = game.world.resources.get(BehaviorCatalogResource);

    for (const { behavior } of CARD_POWERS) {
      expect(behaviors.has(behavior.id)).toBe(true);
    }
  });

  it("deals each player the cards marked for the starting hand, not the spawn card", () => {
    const game = createGame({ initialHand: undefined });

    expect(STARTING_HAND).toContain("tree:tree-birth");
    expect(STARTING_HAND).not.toContain("fixture:spawn");
    for (const playerId of [DEFAULT_PLAYER_ID, THIRD_LOCAL_PLAYER_ID]) {
      expect(game.hand(playerId).cardIds).toEqual(STARTING_HAND);
    }
    // Chaque joueur a sa propre main.
    expect(game.hand(THIRD_LOCAL_PLAYER_ID)).not.toBe(game.hand());

    // Sans sélecteur de famille, une carte en main se choisit directement.
    game.selectCard("tree:tree-birth");
    expect(game.selectedCardId()).toBe("tree:tree-birth");
    game.selectCard("flora:flora-birth");
    expect(game.selectedCardId()).toBe("flora:flora-birth");
  });

  it("uses up the spawn card once placed, and opens the map to the other cards", () => {
    const game = createGame({ initialHand: OPENING_HAND });
    const spawnCost = game.costOf("fixture:spawn");
    expect(spawnCost).toBe(cellCost("fixture"));

    // Sans portée préalable : la cellule tombe au centre de la grille 3×3.
    game.selectCard("fixture:spawn");
    game.clickCell(5, 5);
    expect(game.cellAt(6, 6)).toMatchObject({ essenceId: "fixture" });
    expect(game.cellCount()).toBe(1);
    expect(game.stamina()).toBe(100 - spawnCost);

    // Jouée, elle quitte la main de ce joueur seulement.
    expect(isCardInHand(game.hand(), "fixture:spawn")).toBe(false);
    expect(
      isCardInHand(game.hand(THIRD_LOCAL_PLAYER_ID), "fixture:spawn"),
    ).toBe(true);
    game.frame();
    expect(game.selectedCardId()).toBeNull();
    game.selectCard("fixture:spawn");
    expect(game.selectedCardId()).toBeNull();

    // Les autres cartes se posent dans la portée ouverte, et restent en main.
    const { parents } = layoutBirthShape(
      DEFAULT_FAMILY_BIRTH_SHAPE.mushroom,
      "square",
    );
    game.selectCard("mushroom:mushroom-birth");
    game.clickCell(7, 5);
    expect(game.cellCount()).toBe(1 + parents.length);
    expect(isCardInHand(game.hand(), "mushroom:mushroom-birth")).toBe(true);
    expect(game.selectedCardId()).toBe("mushroom:mushroom-birth");

    // Inerte : la cellule Fixture ne bouge pas au fil des cycles.
    game.advanceCycles(3);
    expect(game.cellAt(6, 6)).toMatchObject({ essenceId: "fixture" });
  });

  it("keeps the spawn card in hand when its placement is refused", () => {
    const game = createGame({
      initialHand: OPENING_HAND,
      player: { initialStamina: 0 },
    });
    game.selectCard("fixture:spawn");

    // Pas assez de stamina.
    game.clickCell(5, 5);
    expect(game.cellCount()).toBe(0);
    expect(isCardInHand(game.hand(), "fixture:spawn")).toBe(true);

    // Hors de la carte.
    game.command({ kind: "set-rules", rules: { staminaCostsDisabled: true } });
    game.clickCell(GRID.gridWidth - 1, GRID.gridHeight - 1);
    expect(game.cellCount()).toBe(0);
    expect(isCardInHand(game.hand(), "fixture:spawn")).toBe(true);
    expect(game.selectedCardId()).toBe("fixture:spawn");

    game.clickCell(5, 5);
    expect(game.cellCount()).toBe(1);
    expect(isCardInHand(game.hand(), "fixture:spawn")).toBe(false);
  });

  it("places a single-use card only once for two clicks in the same frame", () => {
    const game = createGame({ initialHand: OPENING_HAND });
    game.selectCard("fixture:spawn");

    for (const x of [5, 10]) {
      game.platform.press(
        x * CELL_SIZE + CELL_SIZE / 2,
        5 * CELL_SIZE + CELL_SIZE / 2,
      );
    }
    game.act();

    expect(game.cellCount()).toBe(1);
    expect(game.stamina()).toBe(100 - game.costOf("fixture:spawn"));
    expect(isCardInHand(game.hand(), "fixture:spawn")).toBe(false);
  });

  it("only lets a player play the cards of their own hand", () => {
    const game = createGame({ initialHand: ["mushroom:start"] });
    game.selectCard("mushroom:cell");
    expect(game.selectedCardId()).toBeNull();

    // La carte reçue devient jouable, pour ce joueur seulement.
    receiveHand(game.hand(), [...game.hand().cardIds, "mushroom:cell"]);
    game.selectCard("mushroom:cell");
    expect(game.selectedCardId()).toBe("mushroom:cell");

    game.selectPlayer(THIRD_LOCAL_PLAYER_ID);
    expect(game.selectedCardId()).toBeNull();
    game.selectCard("mushroom:cell");
    expect(game.selectedCardId()).toBeNull();
  });

  it("drops the selection when the selected card leaves the hand", () => {
    const game = createGame({
      initialHand: ["mushroom:start", "mushroom:cell"],
    });
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    game.selectCard("mushroom:cell");

    // La main que le client tient perd la carte, comme à l'arrivée d'une
    // trame où le joueur ne l'a plus.
    receiveHand(
      game.hand(),
      game.hand().cardIds.filter((cardId) => cardId !== "mushroom:cell"),
    );
    game.clickCell(6, 5);

    expect(game.selectedCardId()).toBeNull();
    expect(game.cellCount()).toBe(1);
  });

  it("creates a card in the hand of the player who designed it", () => {
    const game = createGame({ initialHand: ["mushroom:start"] });
    const creator = game.world.resources.get(CardCreatorResource);
    const emit = game.events.emit.bind(game.events);

    emit("card-creator:open", undefined);
    emit("card-creator:family", { familyId: "mushroom" });
    emit("card-creator:cell", { x: 1, y: 1 });
    game.frame();
    emit("card-creator:essence", { essenceId: "mushroom-sprout" });
    emit("card-creator:cell", { x: 2, y: 1 });
    emit("card-creator:cell", { x: 2, y: 2 });
    // Posée puis retirée : la case ne compte pas.
    emit("card-creator:cell", { x: 3, y: 3 });
    emit("card-creator:cell", { x: 3, y: 3 });
    game.frame();
    const cost = 3 * cellCost("mushroom") + CARD_COST.assignedEssence;
    expect(creator.cost).toBe(cost);

    emit("card-creator:validate", undefined);
    game.act();

    expect(creator.isOpen).toBe(false);
    expect(game.hand().cardIds).toEqual(["mushroom:start", "custom:1"]);
    expect(isCardInHand(game.hand(THIRD_LOCAL_PLAYER_ID), "custom:1")).toBe(
      false,
    );
    expect(game.cardInHand("custom:1")).toMatchObject({
      label: "Custom 1",
      familyId: "mushroom",
      staminaCost: cost,
    });

    // La carte créée se joue comme les autres, recadrée sur ses cases.
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    game.selectCard("custom:1");
    game.clickCell(6, 6);
    expect(game.cellAt(6, 6)).toMatchObject({ essenceId: "mushroom" });
    expect(game.cellAt(7, 6)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.cellAt(7, 7)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.stamina()).toBe(100 - game.costOf("mushroom:start") - cost);

    // Une seconde carte reçoit l'id suivant.
    emit("card-creator:open", undefined);
    emit("card-creator:family", { familyId: "tree" });
    emit("card-creator:cell", { x: 0, y: 0 });
    emit("card-creator:validate", undefined);
    game.act();
    expect(game.cardInHand("custom:2")).toMatchObject({
      familyId: "tree",
      staminaCost: cellCost("tree"),
    });
  });

  it("creates a card mixing families, with a power on some cells only", () => {
    const game = createGame({ initialHand: ["mushroom:start"] });
    const creator = game.world.resources.get(CardCreatorResource);
    const emit = game.events.emit.bind(game.events);
    const step = <K extends keyof UiEventMap>(
      event: K,
      payload: UiEventMap[K],
    ) => {
      emit(event, payload);
      game.frame();
    };

    step("card-creator:open", undefined);
    step("card-creator:family", { familyId: "mushroom" });
    step("card-creator:cell", { x: 0, y: 0 });
    // Changer de famille ne touche pas aux cellules déjà posées.
    step("card-creator:family", { familyId: "flora" });
    step("card-creator:cell", { x: 1, y: 0 });
    step("card-creator:power", { powerId: POISON_POWER.id });
    step("card-creator:cell", { x: 2, y: 0 });
    step("card-creator:cell", { x: 3, y: 0 });
    expect(creator.cells).toEqual([
      { x: 0, y: 0, familyId: "mushroom" },
      { x: 1, y: 0, familyId: "flora" },
      { x: 2, y: 0, familyId: "flora", powerIds: [POISON_POWER.id] },
      { x: 3, y: 0, familyId: "flora", powerIds: [POISON_POWER.id] },
    ]);
    // Le pouvoir est payé une fois, pour deux cellules qui le portent.
    const cost = cellCost("mushroom") + 3 * cellCost("flora") + CARD_COST.power;
    expect(creator.cost).toBe(cost);

    step("card-creator:validate", undefined);
    game.act();
    expect(game.cardInHand("custom:1")).toMatchObject({
      staminaCost: cost,
    });

    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    game.selectCard("custom:1");
    game.clickCell(6, 6);
    expect(game.cellAt(6, 6)).toMatchObject({ essenceId: "mushroom" });
    expect(game.cellAt(7, 6)).toMatchObject({ essenceId: "flora" });
    const poisonId = POISON_POWER.behavior.id;
    expect(game.behaviorIdsAt(6, 6)).not.toContain(poisonId);
    expect(game.behaviorIdsAt(7, 6)).not.toContain(poisonId);
    expect(game.behaviorIdsAt(8, 6)).toContain(poisonId);
    expect(game.behaviorIdsAt(9, 6)).toContain(poisonId);

    // Le poison de la cellule agit à chaque cycle sur ses voisines.
    const life = (x: number, y: number) =>
      game.world.requireComponent(
        game.world.resources
          .get(CellSpatialResource)
          .getAt(x, y, GRID.gridWidth)!,
        VitalityComponentType,
      ).life;
    const before = life(7, 6);
    game.advanceCycles(1);
    expect(life(7, 6)).toBe(before - POISON_DAMAGE);
  });

  it("silences the cells around a mushroom drawn with the Silencer, for as long as it lives", () => {
    const game = createGame({ initialHand: ["mushroom:start"] });
    const creator = game.world.resources.get(CardCreatorResource);
    const tileInfo = game.world.resources.get(TileInfoExtractionResource);
    const step = <K extends keyof UiEventMap>(
      event: K,
      payload: UiEventMap[K],
    ) => {
      game.events.emit(event, payload);
      game.frame();
    };

    // Un champignon Silencer, une fleur empoisonnée à sa droite, puis une
    // fleur sans pouvoir, hors de portée du Silencer.
    step("card-creator:open", undefined);
    step("card-creator:family", { familyId: "mushroom" });
    step("card-creator:power", { powerId: SILENCER_POWER.id });
    step("card-creator:cell", { x: 0, y: 0 });
    step("card-creator:family", { familyId: "flora" });
    step("card-creator:power", { powerId: POISON_POWER.id });
    step("card-creator:cell", { x: 1, y: 0 });
    step("card-creator:power", { powerId: POISON_POWER.id });
    step("card-creator:cell", { x: 2, y: 0 });
    expect(creator.cells).toEqual([
      { x: 0, y: 0, familyId: "mushroom", powerIds: [SILENCER_POWER.id] },
      { x: 1, y: 0, familyId: "flora", powerIds: [POISON_POWER.id] },
      { x: 2, y: 0, familyId: "flora" },
    ]);
    // Le Silencer se paie comme un autre pouvoir.
    const cost =
      cellCost("mushroom") + 2 * cellCost("flora") + 2 * CARD_COST.power;
    expect(creator.cost).toBe(cost);

    step("card-creator:validate", undefined);
    game.act();
    expect(game.cardInHand("custom:1")).toMatchObject({ staminaCost: cost });
    expect(game.cardInHand("custom:1")?.rulesText).toContain(
      SILENCER_POWER.label,
    );

    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    game.selectCard("custom:1");
    game.clickCell(6, 6);
    expect(game.behaviorIdsAt(6, 6)).toContain(SILENCER_POWER.behavior.id);
    expect(game.behaviorIdsAt(7, 6)).toContain(POISON_POWER.behavior.id);

    const life = (x: number, y: number) =>
      componentAt(game, x, y, VitalityComponentType).life;
    const silenceAt = (x: number, y: number) => {
      game.hoverCell(x, y);
      return (tileInfo.view?.modifiers ?? []).filter(
        ({ attribute }) => attribute === "silence",
      );
    };
    const witness = life(8, 6);
    const silencer = life(6, 6);

    // Le poison est à côté du Silencer : il ne blesse plus ses voisines.
    game.advanceCycles(2);
    expect(life(8, 6)).toBe(witness);
    expect(life(6, 6)).toBe(silencer);
    // Le joueur le lit sur la case, avec le champignon pour auteur.
    expect(silenceAt(7, 6)).toEqual([
      expect.objectContaining({
        operation: "add",
        sourceX: 6,
        sourceY: 6,
        remainingCycles: null,
      }),
    ]);
    expect(silenceAt(7, 6)[0]!.value).toBeGreaterThan(0);
    // La fleur témoin et le Silencer lui-même ne sont pas silencés.
    expect(silenceAt(8, 6)).toEqual([]);
    expect(silenceAt(6, 6)).toEqual([]);

    // Le Silencer mort, son silence tombe avec lui et le poison reprend.
    const { board, plants } = game.session.engine.state;
    plants.condemned.add(6 * board.width + 6);
    game.advanceCycles(1);
    expect(game.cellAt(6, 6)).toBeNull();
    expect(silenceAt(7, 6)).toEqual([]);
    expect(life(8, 6)).toBe(witness);

    game.advanceCycles(1);
    expect(life(8, 6)).toBe(witness - POISON_DAMAGE);
  });

  it("edits a card of the hand: a copy of one the player came with, in place of one created in this game", () => {
    const game = createGame({
      initialHand: ["mushroom:start", "flora:toxic-bloom"],
    });
    const creator = game.world.resources.get(CardCreatorResource);
    const emit = game.events.emit.bind(game.events);

    // Une carte qui n'est pas en main ne s'ouvre pas.
    emit("card-creator:edit", { cardId: "tree:cell" });
    game.frame();
    expect(creator.isOpen).toBe(false);

    // Carte avec laquelle le joueur est entré : le créateur part de son
    // dessin, et la validation en fait une copie.
    emit("card-creator:edit", { cardId: "flora:toxic-bloom" });
    game.frame();
    expect(creator.editedCard).toMatchObject({
      cardId: "flora:toxic-bloom",
      label: "ToxicBloom",
      replaceable: false,
    });
    expect(creator.selectedFamilyId).toBe("flora");
    expect(creator.cost).toBe(game.costOf("flora:toxic-bloom"));
    emit("card-creator:cell", { x: 0, y: 0 });
    emit("card-creator:validate", undefined);
    game.act();
    expect(game.hand().cardIds).toEqual([
      "mushroom:start",
      "flora:toxic-bloom",
      "custom:1",
    ]);
    expect(game.hand().ownCardIds).toEqual(["custom:1"]);
    expect(game.costOf("custom:1")).toBe(
      game.costOf("flora:toxic-bloom") + cellCost("flora"),
    );

    // Une autre carte, pour voir que la suivante reprend bien sa place.
    emit("card-creator:open", undefined);
    emit("card-creator:family", { familyId: "tree" });
    emit("card-creator:cell", { x: 0, y: 0 });
    emit("card-creator:validate", undefined);
    game.act();

    // Carte créée pendant la partie : la nouvelle la remplace, à sa place
    // et sous son nom.
    emit("card-creator:edit", { cardId: "custom:1" });
    game.frame();
    expect(creator.editedCard).toMatchObject({ replaceable: true });
    emit("card-creator:cell", { x: 0, y: 0 });
    emit("card-creator:validate", undefined);
    game.act();
    expect(game.hand().cardIds).toEqual([
      "mushroom:start",
      "flora:toxic-bloom",
      "custom:3",
      "custom:2",
    ]);
    expect(game.hand().ownCardIds).toEqual(["custom:2", "custom:3"]);
    expect(game.cardInHand("custom:3")).toMatchObject({
      label: "Custom 1",
      staminaCost: game.costOf("flora:toxic-bloom"),
    });
  });

  it("discards a card created in this game, and none the player came with", () => {
    const game = createGame({ initialHand: ["mushroom:start"] });
    const emit = game.events.emit.bind(game.events);
    emit("card-creator:open", undefined);
    emit("card-creator:family", { familyId: "tree" });
    emit("card-creator:cell", { x: 0, y: 0 });
    emit("card-creator:validate", undefined);
    game.act();
    game.selectCard("custom:1");

    emit("card:discard", { cardId: "mushroom:start" });
    game.act();
    expect(game.hand().cardIds).toEqual(["mushroom:start", "custom:1"]);

    emit("card:discard", { cardId: "custom:1" });
    game.act();
    expect(game.hand().cardIds).toEqual(["mushroom:start"]);
    expect(game.hand().ownCardIds).toEqual([]);
    // La carte retirée n'est plus celle que le joueur s'apprête à poser.
    game.frame();
    expect(
      game.world.resources.get(CardSelectionResource).getSelectedCardId(),
    ).toBeNull();
  });

  it("creates nothing while the card is incomplete, cancelled or never opened", () => {
    const game = createGame({ initialHand: ["mushroom:start"] });
    const creator = game.world.resources.get(CardCreatorResource);
    const emit = game.events.emit.bind(game.events);
    const handSize = () => game.hand().cardIds.length;

    // Créateur fermé : les gestes sont ignorés.
    emit("card-creator:family", { familyId: "mushroom" });
    emit("card-creator:cell", { x: 0, y: 0 });
    emit("card-creator:validate", undefined);
    game.act();
    expect(handSize()).toBe(1);

    // Sans famille, aucune cellule ne se pose : la validation ne fait rien.
    emit("card-creator:open", undefined);
    emit("card-creator:cell", { x: 0, y: 0 });
    emit("card-creator:power", { powerId: POISON_POWER.id });
    emit("card-creator:validate", undefined);
    game.act();
    expect(creator.isOpen).toBe(true);
    expect(creator.cells).toEqual([]);
    expect(creator.selectedPowerIds).toEqual([]);
    expect(handSize()).toBe(1);

    // Une essence d'une autre famille, ou non assignable, est refusée.
    emit("card-creator:family", { familyId: "mushroom" });
    game.frame();
    emit("card-creator:essence", { essenceId: "flora" });
    emit("card-creator:essence", { essenceId: "sacred-tree" });
    game.frame();
    expect(creator.selectedEssenceId).toBeNull();
    // Un pouvoir inconnu, ou réservé à une autre famille, est refusé aussi.
    emit("card-creator:power", { powerId: POISON_POWER.id });
    emit("card-creator:power", { powerId: "ghost" });
    game.frame();
    expect(creator.selectedPowerIds).toEqual([]);
    // Une famille non jouable, ou fermée à la création, est refusée aussi.
    emit("card-creator:family", { familyId: "static" });
    emit("card-creator:family", { familyId: "fixture" });
    game.frame();
    expect(creator.selectedFamilyId).toBe("mushroom");

    emit("card-creator:close", undefined);
    game.frame();
    expect(creator.isOpen).toBe(false);
    expect(handSize()).toBe(1);
  });

  it("lets a family reproduce only once its cells are grown", () => {
    const { birth } = layoutBirthShape(
      DEFAULT_FAMILY_BIRTH_SHAPE.flora,
      "square",
    );
    const game = createGame({ gameData: { growthCycles: { flora: 2 } } });
    placeSpawn(game);
    game.selectCard("flora:flora-birth");
    game.clickCell(6, 1);
    const placed = game.cellCount();

    // Les parents poussent encore au cycle 1 : aucune naissance.
    game.advanceCycles(1);
    expect(game.cellCount()).toBe(placed);
    expect(game.cellAt(6 + birth.x, 1 + birth.y)).toBeNull();

    // Adultes au cycle 2, ils font naître la case vide.
    game.advanceCycles(1);
    expect(game.cellAt(6 + birth.x, 1 + birth.y)).toMatchObject({
      essenceId: "flora",
    });
  });

  /** Composant d'une cellule posée, pour lire ou forcer son état. */
  function componentAt<T>(
    game: ReturnType<typeof createGame>,
    x: number,
    y: number,
    type: ComponentType<T>,
  ): T {
    const entity = game.world.resources
      .get(CellSpatialResource)
      .getAt(x, y, GRID.gridWidth)!;
    return game.world.requireComponent(entity, type);
  }

  /**
   * Joue la Spawn : sa Fixture en (5, 5) ne pousse pas et ouvre aussitôt une
   * portée de semis de 4 cases, là où une cellule qui pousse n'en ouvre pas.
   */
  function placeSpawn(game: ReturnType<typeof createGame>): void {
    game.selectCard("fixture:spawn");
    game.clickCell(4, 4);
    expect(game.cellAt(5, 5)).toMatchObject({ essenceId: "fixture" });
  }

  it("gives the spawn fixture no reproducibility", () => {
    const game = createGame({ gameData: { growthCycles: NO_GROWTH_CYCLES } });
    placeSpawn(game);
    expect(componentAt(game, 5, 5, ReproductionComponentType).points).toBe(0);
  });

  it("lists in the tooltip the modifiers a cell carries, with itself as their author", () => {
    const game = createGame({ gameData: { growthCycles: NO_GROWTH_CYCLES } });
    placeSpawn(game);
    const tileInfo = game.world.resources.get(TileInfoExtractionResource);
    // Innés : ni nom d'effet, ni échéance.
    const own = {
      name: null,
      sourceName: contentMessage("essences.fixture.name", "Fixture"),
      sourceX: 5,
      sourceY: 5,
      remainingCycles: null,
    };

    game.hoverCell(5, 5);
    // La portée que donne la carte, puis l'immunité de l'essence.
    expect(tileInfo.view?.modifiers).toEqual(
      expect.arrayContaining([
        {
          attribute: "seedRange",
          operation: "add",
          value: declaredSeedRange(
            CARD_DEFINITIONS.find(({ id }) => id === "fixture:spawn")!
              .behaviors,
          ),
          ...own,
        },
        {
          attribute: "damageResistance",
          operation: "add",
          value: 1,
          ...own,
        },
      ]),
    );
    expect(tileInfo.view?.modifiers).toHaveLength(2);
    // Sans modificateur de vie maximale, l'infobulle montre la base.
    expect(tileInfo.view?.cell).toMatchObject(
      componentAt(game, 5, 5, VitalityComponentType),
    );
  });

  it("leaves the spawn fixture untouched by its neighbours' damage", () => {
    const game = createGame({ gameData: { growthCycles: NO_GROWTH_CYCLES } });
    placeSpawn(game);
    game.selectCard("flora:cell");
    game.clickCell(7, 5);
    game.selectCard("flora:poison-flora");
    game.clickCell(6, 5);
    const lifeAt = (x: number, y: number) =>
      componentAt(game, x, y, VitalityComponentType).life;
    const full = lifeAt(5, 5);
    const flora = lifeAt(7, 5);

    // Le poison frappe ses deux voisines ; la Fixture annule tous ses dégâts.
    game.advanceCycles(3);
    expect(lifeAt(7, 5)).toBe(flora - 3 * POISON_DAMAGE);
    expect(lifeAt(5, 5)).toBe(full);
  });

  it("opens no seed range around a cell until it is grown", () => {
    const game = createGame({
      gameData: { growthCycles: { ...NO_GROWTH_CYCLES, mushroom: 2 } },
    });
    // Le semis à l'aveugle de la carte Start ne dépend d'aucune portée.
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    const stamina = game.stamina();
    game.selectCard("mushroom:cell");
    const sowNextToIt = () => game.clickCell(6, 5);

    // Tant que la cellule pousse, rien ne se sème à côté d'elle.
    sowNextToIt();
    expect(game.cellAt(6, 5)).toBeNull();
    game.advanceCycles(1);
    sowNextToIt();
    expect(game.cellAt(6, 5)).toBeNull();
    expect(game.stamina()).toBe(stamina);

    // Adulte au cycle 2, elle ouvre sa portée.
    game.advanceCycles(1);
    sowNextToIt();
    expect(game.cellAt(6, 5)).toMatchObject({ essenceId: "mushroom" });
    expect(game.stamina()).toBe(stamina - game.costOf("mushroom:cell"));
  });

  it("keeps the cycle effect of a growing cell silent until it is grown", () => {
    const game = createGame({
      gameData: { growthCycles: { ...NO_GROWTH_CYCLES, flora: 2 } },
    });
    placeSpawn(game);
    game.selectCard("flora:cell");
    game.clickCell(8, 6);
    game.selectCard("flora:poison-flora");
    game.clickCell(9, 6);
    const lifeOfNeighbor = () =>
      componentAt(game, 8, 6, VitalityComponentType).life;
    const full = lifeOfNeighbor();

    // Le poison pousse encore au cycle 1 : sa voisine ne perd rien.
    game.advanceCycles(1);
    expect(lifeOfNeighbor()).toBe(full);

    // Adulte au cycle 2, il frappe à chaque cycle.
    game.advanceCycles(1);
    expect(lifeOfNeighbor()).toBe(full - POISON_DAMAGE);
    game.advanceCycles(1);
    expect(lifeOfNeighbor()).toBe(full - 2 * POISON_DAMAGE);
  });

  it("gives no death effect to a cell that dies while growing", () => {
    const GROWTH = 3;
    /**
     * Un poison adulte en (7, 5) tue l'explosive en (8, 5), entre lui et un
     * témoin en (9, 5). `explosiveAge` : cycles vécus par l'explosive avant
     * le coup fatal.
     */
    const killExplosive = (explosiveAge: number) => {
      const game = createGame({
        gameData: { growthCycles: { ...NO_GROWTH_CYCLES, flora: GROWTH } },
      });
      placeSpawn(game);
      game.selectCard("flora:poison-flora");
      game.clickCell(7, 5);
      game.advanceCycles(GROWTH);
      game.selectCard("flora:explosive-flora");
      game.clickCell(8, 5);
      game.selectCard("flora:cell");
      game.clickCell(9, 5);
      game.advanceCycles(explosiveAge);

      // Le prochain coup de poison l'achève : sa vie est forcée
      // dans le moteur, le client la découvre avec sa mort.
      const { board } = game.session.engine.state;
      board.cells.get(5 * board.width + 8)!.life = POISON_DAMAGE;
      game.advanceCycles(1);
      expect(game.cellAt(8, 5)).toBeNull();
      return game;
    };

    // Morte au cycle 1 de sa pousse : pas d'explosion, ses voisines vivent.
    const young = killExplosive(0);
    expect(young.cellAt(7, 5)).not.toBeNull();
    expect(young.cellAt(9, 5)).not.toBeNull();
    const witness = componentAt(young, 9, 5, VitalityComponentType);
    expect(witness.life).toBe(witness.maximumLife);

    // Morte adulte : l'explosion frappe ses deux voisines.
    const adult = killExplosive(GROWTH);
    const left = FAMILY_LIFE.flora! - EXPLOSIVE_DAMAGE;
    for (const x of [7, 9]) {
      if (left <= 0) expect(adult.cellAt(x, 5)).toBeNull();
      else
        expect(componentAt(adult, x, 5, VitalityComponentType).life).toBe(left);
    }
  });

  it("holds the birth effect of a cell until it is grown, then applies it once", () => {
    const game = createGame({
      gameData: { growthCycles: { ...NO_GROWTH_CYCLES, mushroom: 2 } },
    });
    placeSpawn(game);
    game.selectCard("mushroom:cell");
    game.clickCell(7, 5);
    const pointsOfNeighbor = () =>
      componentAt(game, 7, 5, ReproductionComponentType).points;
    const initial = pointsOfNeighbor();

    // Vitality : +5 de reproductibilité aux voisines, à la naissance.
    game.selectCard("mushroom:vitality-mushroom");
    game.clickCell(8, 5);
    game.frame();
    expect(pointsOfNeighbor()).toBe(initial);
    game.advanceCycles(1);
    expect(pointsOfNeighbor()).toBe(initial);

    // Adulte au cycle 2 : l'effet de naissance se déclenche, une seule fois.
    game.advanceCycles(1);
    expect(pointsOfNeighbor()).toBe(initial + 5);
    game.advanceCycles(2);
    expect(pointsOfNeighbor()).toBe(initial + 5);
  });

  it("applies the birth effect at once for a family that does not grow", () => {
    const game = createGame();
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    const initial = componentAt(game, 5, 5, ReproductionComponentType).points;

    game.selectCard("mushroom:vitality-mushroom");
    game.clickCell(6, 5);
    game.frame();
    expect(componentAt(game, 5, 5, ReproductionComponentType).points).toBe(
      initial + 5,
    );
  });

  it("raises the aura of a tree only once it is grown", () => {
    const game = createGame({
      gameData: { growthCycles: { ...NO_GROWTH_CYCLES, tree: 2 } },
    });
    const modifiers = game.world.resources.get(ModifierStoreResource);
    game.selectCard("tree:start");
    game.clickCell(5, 5);

    game.advanceCycles(1);
    expect(modifiers.getAt(6, 5)).toHaveLength(0);
    game.advanceCycles(1);
    expect(modifiers.getAt(6, 5)).toHaveLength(1);
  });

  it("shows no reproduction score for a growing cell", () => {
    const game = createGame({ gameData: { growthCycles: { mushroom: 2 } } });
    const overlays = game.world.resources.get(MapDebugOverlaysResource);
    game.world.resources.get(DevSettingsResource).reproductibilityMapEnabled =
      true;
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    game.frame();
    expect(overlays.reproductibility?.livingCells).toEqual([
      { x: 5, y: 5, score: 0 },
    ]);

    game.advanceCycles(1);
    expect(overlays.reproductibility?.livingCells).toEqual([
      { x: 5, y: 5, score: 0 },
    ]);

    game.advanceCycles(1);
    expect(overlays.reproductibility?.livingCells).toEqual([
      { x: 5, y: 5, score: 10 },
    ]);
  });

  it("re-extracts a growing cell every cycle until it is grown", () => {
    const game = createGame({ gameData: { growthCycles: { mushroom: 3 } } });
    const extraction = game.world.resources.get(MapExtractionResource);
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    expect(extraction.pendingUpdate).toMatchObject({
      kind: "full",
      snapshot: { livingCells: [{ x: 5, y: 5, growthRatio: 0.25 }] },
    });

    for (const growthRatio of [0.5, 0.75, 1]) {
      extraction.pendingUpdate = null;
      game.advanceCycles(1);
      expect(extraction.pendingUpdate).toMatchObject({
        kind: "delta",
        delta: { changedCells: [{ x: 5, y: 5, alive: true, growthRatio }] },
      });
    }

    // Adulte : la cellule n'est plus redessinée.
    extraction.pendingUpdate = null;
    game.advanceCycles(1);
    expect(extraction.pendingUpdate).toBeNull();
  });

  it("re-extracts a cell whose life drops under the weather", () => {
    const game = createGame();
    const extraction = game.world.resources.get(MapExtractionResource);
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    expect(extraction.pendingUpdate).toMatchObject({
      kind: "full",
      snapshot: { livingCells: [{ x: 5, y: 5, alive: true, lifeRatio: 1 }] },
    });

    // Le renderer consomme l'image complète ; la suite arrive en deltas.
    extraction.pendingUpdate = null;
    game.advanceCycles(9);
    expect(extraction.pendingUpdate).toBeNull();

    // Au cycle 10, le froid (< 25 °C) blesse le champignon.
    game.advanceCycles(1);
    expect(extraction.pendingUpdate).toMatchObject({
      kind: "delta",
      delta: {
        changedCells: [
          {
            x: 5,
            y: 5,
            alive: true,
            lifeRatio:
              (FAMILY_LIFE.mushroom! - COLD_DAMAGE) / FAMILY_LIFE.mushroom!,
          },
        ],
      },
    });
  });

  it("re-extracts the cells hurt or killed by a neighbour's effect", () => {
    const game = createGame();
    const extraction = game.world.resources.get(MapExtractionResource);
    game.selectCard("flora:start");
    game.clickCell(8, 6);
    game.selectCard("flora:poison-flora");
    game.clickCell(9, 6);
    extraction.pendingUpdate = null;

    // Le poison frappe à chaque cycle les 8 cases voisines.
    const life = FAMILY_LIFE.flora!;
    const cyclesToDie = Math.ceil(life / POISON_DAMAGE);
    expect(cyclesToDie).toBeGreaterThan(3);
    game.advanceCycles(2);
    const update = extraction.pendingUpdate as MapRenderUpdate | null;
    expect(update?.kind).toBe("delta");
    const start =
      update?.kind === "delta"
        ? update.delta.changedCells.find(({ x, y }) => x === 8 && y === 6)
        : undefined;
    expect(start).toMatchObject({
      alive: true,
      lifeRatio: (life - 2 * POISON_DAMAGE) / life,
    });

    extraction.pendingUpdate = null;
    game.advanceCycles(1);
    expect(extraction.pendingUpdate).toMatchObject({
      kind: "delta",
      delta: {
        changedCells: [
          {
            x: 8,
            y: 6,
            alive: true,
            lifeRatio: (life - 3 * POISON_DAMAGE) / life,
          },
        ],
      },
    });

    // À 0 point de vie, la case est extraite comme morte.
    extraction.pendingUpdate = null;
    game.advanceCycles(cyclesToDie - 3);
    expect(game.cellAt(8, 6)).toBeNull();
    const last = extraction.pendingUpdate as MapRenderUpdate | null;
    expect(
      last?.kind === "delta"
        ? last.delta.changedCells.find(({ x, y }) => x === 8 && y === 6)
        : undefined,
    ).toMatchObject({ alive: false, lifeRatio: 0 });
  });

  it("places the waypoint of the player on a right click, moves it, and removes it on a second one", () => {
    const game = createGame();
    const { board } = game.session.engine.state;
    expect(game.shownWaypoint()).toBeNull();

    game.rightClickCell(7, 4);
    expect(game.serverWaypoint()).toBe(indexOf(board, 7, 4));
    expect(game.shownWaypoint()).toEqual({
      x: 7,
      y: 4,
      color: BLUE_TEAM_COLOR,
    });

    game.rightClickCell(12, 9);
    expect(game.serverWaypoint()).toBe(indexOf(board, 12, 9));
    expect(game.shownWaypoint()).toMatchObject({ x: 12, y: 9 });

    // Sur la case où il est déjà : il est retiré.
    game.rightClickCell(12, 9);
    expect(game.serverWaypoint()).toBeUndefined();
    expect(game.shownWaypoint()).toBeNull();
  });

  it("places a waypoint with no card in hand, on a tile that is taken, without playing anything", () => {
    const game = createGame();
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    const cells = game.cellCount();
    const stamina = game.stamina();

    // La carte est encore choisie : le clic droit ne la joue pas.
    game.rightClickCell(5, 5);
    game.rightClickCell(9, 9);

    expect(game.shownWaypoint()).toMatchObject({ x: 9, y: 9 });
    expect(game.cellCount()).toBe(cells);
    expect(game.stamina()).toBe(stamina);
  });

  it("keeps a waypoint per player, and shows only the one of the player holding the mouse", () => {
    const game = createGame();
    const { board } = game.session.engine.state;
    game.rightClickCell(3, 3);

    game.selectPlayer(THIRD_LOCAL_PLAYER_ID);
    expect(game.shownWaypoint()).toBeNull();
    game.rightClickCell(15, 10);
    expect(game.shownWaypoint()).toEqual({
      x: 15,
      y: 10,
      color: RED_TEAM_COLOR,
    });
    expect(game.serverWaypoint(THIRD_LOCAL_PLAYER_ID)).toBe(
      indexOf(board, 15, 10),
    );
    // Celui du premier joueur n'a pas bougé.
    expect(game.serverWaypoint()).toBe(indexOf(board, 3, 3));

    game.selectPlayer(DEFAULT_PLAYER_ID);
    expect(game.shownWaypoint()).toMatchObject({ x: 3, y: 3 });
  });

  it("ignores a right click off the map", () => {
    const game = createGame();
    game.platform.press(-5, -5, 2);
    game.act();
    expect(game.serverWaypoint()).toBeUndefined();
    expect(game.shownWaypoint()).toBeNull();
  });

  it("runs a Sprout 2 toward the waypoint of its player, and tells its head from its trail", () => {
    const required = SPROUT_2_RUNNER.bufferCycles;
    const game = createGame();
    const grid = gridOf(game.session.engine.state.board);
    const tileInfo = game.world.resources.get(TileInfoExtractionResource);
    const runnerAt = ({ x, y }: { x: number; y: number }) => {
      game.hoverCell(x, y);
      return tileInfo.view?.cell?.runner;
    };
    game.selectCard("mushroom:start");
    game.clickCell(2, 2);
    game.selectCard(MUSHROOM_SPROUT_2_CARD.id);
    game.clickCell(5, 2);
    const start = { x: 5, y: 2 };
    const target = { x: 9, y: 4 };
    const path = grid.findStraightPath(start, target);

    // Sans waypoint, la tête est prête et attend.
    game.advanceCycles(required);
    expect(game.cellCount()).toBe(2);
    expect(runnerAt(start)).toEqual({ waited: required, required });

    game.rightClickCell(target.x, target.y);
    for (let born = 1; born < path.length; born++) {
      game.advanceCycles(1);
      const head = path[born]!;
      expect(game.cellAt(head.x, head.y)).toMatchObject({
        essenceId: MUSHROOM_SPROUT_2_ESSENCE_ID,
      });
      // La née vient d'arriver : elle n'a rien attendu, et celle d'avant
      // n'est plus une tête.
      expect(runnerAt(head)).toEqual({ waited: 0, required });
      expect(runnerAt(path[born - 1]!)).toBeNull();

      game.advanceCycles(required - 1);
      expect(runnerAt(head)).toEqual({ waited: required - 1, required });
      expect(game.cellCount()).toBe(2 + born);
    }
  });

  it("releases every platform listener on destroy", () => {
    const { platform, client } = createGame();
    expect(platform.listenerCount).toBeGreaterThan(0);
    client.destroy();
    expect(platform.listenerCount).toBe(0);
  });
});
