import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";
import { DEFAULT_FAMILY_GROWTH_CYCLES } from "@/shared/contracts/Growth";
import {
  DEFAULT_FAMILY_BIRTH_SHAPE,
  layoutBirthShape,
  type BirthShapeId,
} from "@/shared/contracts/BirthShape";
import { CARD_DEFINITIONS } from "@/shared/cards/Card.catalog";
import { CARD_COST } from "@/shared/cards/CardCost";
import {
  CARD_POWERS,
  DUPLICATION_POWER,
  POISON_POWER,
} from "@/shared/cards/CardPower";
import {
  CardCatalogResource,
  CardCreatorResource,
  CardHandComponentType,
  CardSelectionResource,
  type CardId,
  type EssenceFamilyId,
} from "../Cards/main";
import { SELECTABLE_ESSENCE_FAMILY_IDS } from "../Cards/Resources/CardCatalog.resource";
import {
  LivingCellComponentType,
  SimulationCycleResource,
  VitalityComponentType,
  WeatherSnapshotResource,
} from "../Core/Contracts/Cell.contract";
import {
  PlayerIndexResource,
  StaminaComponentType,
} from "../Core/Contracts/Player.contract";
import { SeasonStateResource } from "../Core/Contracts/Season.contract";
import { FakePlatform } from "../Core/Runtime/FakePlatform";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  DevSettingsResource,
  GameBalanceResource,
  SimulationSpeedResource,
  uiEvents,
  UiLayersResource,
} from "../Core/Runtime/RuntimeResources";
import { BehaviorSetComponentType } from "../Map/Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../Map/Components/EssenceRef.component";
import { GridPositionComponentType } from "../Map/Components/GridPosition.component";
import { OwnershipComponentType } from "../Map/Components/Ownership.component";
import {
  GridResource,
  HoveredGridCellResource,
  MapCameraResource,
  MapDebugOverlaysResource,
  MapExtractionResource,
  MapViewportResource,
  ModifierIndexResource,
  SpatialIndexResource,
  TileInfoExtractionResource,
} from "../Map/main";
import {
  DEFAULT_PLAYER_ID,
  THIRD_LOCAL_PLAYER_ID,
} from "../Player/Types/PlayerUi.type";
import { BehaviorCatalogResource } from "../Plants/main";
import { computeSeasonalWeather } from "../Weather/main";
import type { MapRenderUpdate } from "../Map/Types/Render.type";
import type { GameConfig } from "./GameConfig";
import { registerGameSimulation } from "./registerGameFeatures";

const CELL_SIZE = 16;
const GRID = { gridWidth: 20, gridHeight: 15 };
/** 320 × 240 px : la carte de 20 × 15 cases de 16 px remplit l'écran. */
const SCREEN = { width: 320, height: 240 };

type UiEventMap = {
  "card:select": { cardId: CardId };
  "essence:select": { essenceId: EssenceFamilyId };
  "birth-shape:select": { familyId: EssenceFamilyId; shapeId: BirthShapeId };
  "player:select": { playerId: string };
  "card-creator:open": void;
  "card-creator:close": void;
  "card-creator:family": { familyId: EssenceFamilyId };
  "card-creator:essence": { essenceId: string | null };
  "card-creator:power": { powerId: string };
  "card-creator:cell": { x: number; y: number };
  "card-creator:validate": void;
  "map:clear": void;
};

/** Toutes les familles adultes dès leur apparition. */
const NO_GROWTH = Object.fromEntries(
  Object.keys(DEFAULT_FAMILY_GROWTH_CYCLES).map((familyId) => [familyId, 0]),
);

/** Toutes les cartes jouables : chaque test joue celle dont il a besoin. */
const FULL_HAND = CARD_DEFINITIONS.filter(({ familyId }) =>
  SELECTABLE_ESSENCE_FAMILY_IDS.includes(familyId),
).map(({ id }) => id);

function createGame(config: GameConfig = {}) {
  const platform = new FakePlatform(SCREEN.width, SCREEN.height);
  const runtime = new GameRuntime();
  registerGameSimulation(runtime, platform, {
    // Horloge arrêtée et stamina figée : chaque test avance le temps lui-même.
    simulation: { initialSpeed: 0, minSpeed: 0, maxSpeed: 10 },
    map: GRID,
    // Main complète par défaut : un test sur la main fixe la sienne.
    initialHand: FULL_HAND,
    ...config,
    // Sans durée de pousse par défaut : un test qui la vérifie la fixe.
    gameData: {
      staminaRecoveryPerSecond: 0,
      growthCycles: NO_GROWTH,
      ...config.gameData,
    },
  });
  const world = runtime.world;
  const events = uiEvents<UiEventMap>(world);

  const game = {
    platform,
    runtime,
    world,
    events,
    frame(dtMs = 0): void {
      runtime.tick(dtMs);
    },
    /** Avance la simulation d'exactement `count` cycles, un par frame. */
    advanceCycles(count: number): void {
      const speed = world.resources.get(SimulationSpeedResource);
      const previous = speed.stepsPerSecond;
      speed.stepsPerSecond = 1;
      for (let cycle = 0; cycle < count; cycle++) runtime.tick(1_000);
      speed.stepsPerSecond = previous;
    },
    selectFamily(essenceId: EssenceFamilyId): void {
      events.emit("essence:select", { essenceId });
      runtime.tick(0);
    },
    selectCard(cardId: CardId): void {
      events.emit("card:select", { cardId });
      runtime.tick(0);
    },
    selectPlayer(playerId: string): void {
      events.emit("player:select", { playerId });
      runtime.tick(0);
    },
    /** Clique au centre d'une case de grille (grille non décalée). */
    clickCell(x: number, y: number): void {
      platform.press(
        x * CELL_SIZE + CELL_SIZE / 2,
        y * CELL_SIZE + CELL_SIZE / 2,
      );
      runtime.tick(0);
    },
    hoverCell(x: number, y: number): void {
      platform.pointer = {
        x: x * CELL_SIZE + CELL_SIZE / 2,
        y: y * CELL_SIZE + CELL_SIZE / 2,
      };
      runtime.tick(0);
    },
    cellAt(x: number, y: number) {
      const entity = world.resources
        .get(SpatialIndexResource)
        .getAt(x, y, world.resources.get(GridResource).width);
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
        .get(SpatialIndexResource)
        .getAt(x, y, world.resources.get(GridResource).width);
      return entity === undefined
        ? []
        : world.requireComponent(entity, BehaviorSetComponentType).behaviorIds;
    },
    cellCount(): number {
      return world.resources.get(SpatialIndexResource).size;
    },
    hand(playerId: string = DEFAULT_PLAYER_ID) {
      const entity = world.resources.get(PlayerIndexResource).get(playerId)!;
      return world.requireComponent(entity, CardHandComponentType);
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
          LivingCellComponentType,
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

describe("game simulation without a renderer", () => {
  it("registers no display object: the simulation is headless", () => {
    const { platform, frame } = createGame();
    frame(16);
    expect(platform.stage.children).toHaveLength(0);
  });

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
    expect(game.costOf("mushroom:start")).toBe(CARD_COST.cell);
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
    const game = createGame({ player: { initialStamina: 2 * CARD_COST.cell } });
    const afterStart = 2 * CARD_COST.cell - game.costOf("tree:start");
    expect(game.costOf("tree:five-cell-cross")).toBeGreaterThan(afterStart);
    game.selectFamily("tree");
    game.selectCard("tree:start");
    game.clickCell(5, 5);
    expect(game.stamina()).toBe(afterStart);

    game.selectCard("tree:five-cell-cross");
    game.clickCell(6, 6);
    expect(game.cellCount()).toBe(1);
    expect(game.stamina()).toBe(afterStart);

    game.world.resources.get(DevSettingsResource).cardStaminaCostsDisabled =
      true;
    game.clickCell(6, 6);
    expect(game.cellCount()).toBe(6);
    expect(game.stamina()).toBe(afterStart);
  });

  it("recovers stamina with real time, up to the maximum", () => {
    const game = createGame({
      gameData: { staminaRecoveryPerSecond: 10 },
      player: { initialStamina: 50 },
    });
    game.frame(500);
    expect(game.stamina()).toBe(55);
    game.frame(60_000);
    expect(game.stamina()).toBe(100);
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
    const panel = new Container();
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
      .getPreviewPlaceable();
    expect(preview?.getWorldCells().map(({ x, y }) => ({ x, y }))).toEqual([
      { x: 3, y: 2 },
      { x: 4, y: 2 },
      { x: 5, y: 2 },
    ]);

    game.platform.pointer = null;
    game.frame();
    expect(
      game.world.resources.get(CardSelectionResource).getPreviewPlaceable(),
    ).toBeNull();
  });

  it("clears the map, its modifiers and the card selection", () => {
    const game = createGame();
    game.selectFamily("tree");
    game.selectCard("tree:start");
    game.clickCell(5, 5);
    game.selectCard("tree:cell");
    game.clickCell(7, 5);
    game.advanceCycles(1);
    const modifiers = game.world.resources.get(ModifierIndexResource);
    expect(modifiers.getAt(8, 5)).toHaveLength(1);

    game.events.emit("map:clear", undefined);
    game.frame();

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
    game.frame();
    expect(game.cellAt(5, 4)).not.toBeNull();
    const cellCount = game.cellCount();

    // 100 × 60 px : la case (5, 4) sort de l'écran mais reste dans le modèle.
    game.platform.resize(100, 60);
    game.frame();
    const grid = game.world.resources.get(GridResource);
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
    game.selectFamily("tree");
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
      modifiers: [
        {
          property: "degrees",
          mode: "absolute",
          value: -2,
          sourceName: "Tree",
          sourceX: 7,
          sourceY: 5,
        },
      ],
    });

    game.hoverCell(7, 5);
    expect(tileInfo.view).toMatchObject({
      x: 7,
      y: 5,
      cell: { essenceName: "Tree", playerId: DEFAULT_PLAYER_ID },
    });

    // Une case diagonale n'est pas dans l'aura orthogonale de l'arbre.
    game.hoverCell(8, 6);
    expect(tileInfo.view).toEqual({ x: 8, y: 6, cell: null, modifiers: [] });

    const revision = tileInfo.revision;
    game.frame();
    expect(tileInfo.revision).toBe(revision);

    game.platform.pointer = null;
    game.frame();
    expect(tileInfo.view).toBeNull();
  });

  it("extracts debug overlays for the selected team only when enabled", () => {
    const game = createGame();
    const overlays = game.world.resources.get(MapDebugOverlaysResource);
    const settings = game.world.resources.get(DevSettingsResource);
    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    expect(overlays.seedRange).toBeNull();
    expect(overlays.reproductibility).toBeNull();

    settings.seedRangeMapEnabled = true;
    settings.reproductibilityMapEnabled = true;
    game.frame();
    // Carré de rayon 4 autour de (5,5), moins la case occupée.
    expect(overlays.seedRange?.coveredCells).toHaveLength(9 * 9 - 1);
    expect(overlays.reproductibility?.livingCells).toEqual([
      { x: 5, y: 5, score: expect.any(Number) },
    ]);

    game.selectPlayer(THIRD_LOCAL_PLAYER_ID);
    expect(overlays.seedRange?.coveredCells).toHaveLength(0);

    settings.seedRangeMapEnabled = false;
    settings.reproductibilityMapEnabled = false;
    game.frame();
    expect(overlays.seedRange).toBeNull();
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
    const settings = game.world.resources.get(DevSettingsResource);
    const season = game.world.resources.get(SeasonStateResource);
    const weather = () => game.world.resources.get(WeatherSnapshotResource);

    settings.weatherOverride = { enabled: true, windStrength: 7, degrees: 33 };
    game.advanceCycles(3);
    expect(weather()).toEqual({
      cycle: 3,
      season: "Summer",
      windStrength: 7,
      degrees: 33,
    });

    settings.weatherOverride = { enabled: false, windStrength: 7, degrees: 33 };
    game.frame();
    expect(weather()).toEqual({
      cycle: 3,
      season: "Summer",
      ...computeSeasonalWeather(season.transition),
    });
  });

  it("produces at most one cycle per frame, whatever the frame duration", () => {
    const game = createGame({ simulation: { initialSpeed: 10, maxSpeed: 10 } });
    game.frame(5_000);
    expect(game.world.resources.get(SimulationCycleResource).current).toBe(1);
  });

  it("gives the same world whether a cycle spans one frame or several", () => {
    let placedCells = 0;
    function play(framesPerCycle: number): string[] {
      const game = createGame();
      game.selectFamily("flora");
      game.selectCard("flora:start");
      game.clickCell(8, 6);
      game.selectCard("flora:flora-birth");
      game.clickCell(9, 5);
      placedCells = game.cellCount();
      game.world.resources.get(SimulationSpeedResource).stepsPerSecond = 1;
      for (let frame = 0; frame < 6 * framesPerCycle; frame++) {
        game.frame(1_000 / framesPerCycle);
      }
      expect(game.world.resources.get(SimulationCycleResource).current).toBe(6);
      return game.snapshot();
    }

    const reference = play(1);
    expect(reference.length).toBeGreaterThan(placedCells);
    expect(play(4)).toEqual(reference);
    expect(play(1)).toEqual(reference);
  });

  it("births the empty cell of the flora birth pattern on the next cycle", () => {
    const { birth, parents } = layoutBirthShape(
      DEFAULT_FAMILY_BIRTH_SHAPE.flora,
    );
    const game = createGame();
    game.selectFamily("flora");
    game.selectCard("flora:start");
    game.clickCell(8, 6);
    game.selectCard("flora:flora-birth");
    game.clickCell(9, 5);
    expect(game.cellCount()).toBe(1 + parents.length);
    expect(game.cellAt(9 + birth.x, 5 + birth.y)).toBeNull();
    expect(game.costOf("flora:flora-birth")).toBe(
      parents.length * CARD_COST.cell,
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
    const { birth, parents } = layoutBirthShape("cross");
    const game = createGame({ gameData: { birthShapes: { flora: "cross" } } });
    game.selectFamily("flora");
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

  it("switches the birth shape of a family during the game", () => {
    const game = createGame();
    const selectShape = (shapeId: BirthShapeId): void => {
      game.events.emit("birth-shape:select", { familyId: "flora", shapeId });
      game.frame();
    };
    game.selectFamily("flora");
    game.selectCard("flora:start");
    game.clickCell(8, 6);

    // La carte déjà sélectionnée pose la nouvelle forme dès le changement.
    game.selectCard("flora:flora-birth");
    selectShape("diagonal");
    game.clickCell(9, 5);
    const diagonal = layoutBirthShape("diagonal");
    expect(game.cellCount()).toBe(1 + diagonal.parents.length);
    for (const parent of diagonal.parents) {
      expect(game.cellAt(9 + parent.x, 5 + parent.y)).not.toBeNull();
    }

    // Les cellules en place suivent la règle courante : sous « cross », la
    // diagonale posée ne fait rien naître.
    selectShape("cross");
    game.advanceCycles(1);
    expect(game.cellAt(9 + diagonal.birth.x, 5 + diagonal.birth.y)).toBeNull();

    selectShape("diagonal");
    game.advanceCycles(1);
    expect(
      game.cellAt(9 + diagonal.birth.x, 5 + diagonal.birth.y),
    ).toMatchObject({ essenceId: "flora" });
  });

  it("ignores a birth shape for a family that follows none", () => {
    const game = createGame();
    const balance = game.world.resources.get(GameBalanceResource);
    game.events.emit("birth-shape:select", {
      familyId: "static",
      shapeId: "cross",
    });
    game.frame();
    expect(balance.birthShapeRevision).toBe(0);
    expect(balance.getBirthShape("static")).toBeUndefined();
  });

  it("plays a card created by a player, with one essence per cell", () => {
    const game = createGame({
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
    const cost = 3 * CARD_COST.cell + CARD_COST.assignedEssence;
    expect(game.costOf("custom:sprout-line")).toBe(cost);

    game.selectCard("mushroom:start");
    game.clickCell(5, 5);
    game.selectCard("custom:sprout-line");
    game.clickCell(6, 6);

    expect(game.cellAt(6, 6)).toMatchObject({ essenceId: "mushroom" });
    expect(game.cellAt(7, 6)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.cellAt(8, 6)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.cellCount()).toBe(4);
    expect(game.stamina()).toBe(100 - game.costOf("mushroom:start") - cost);

    // Tournée d'un quart de tour, chaque case garde son essence.
    game.platform.pressKey("KeyR");
    game.clickCell(3, 2);
    expect(game.cellAt(3, 2)).toMatchObject({ essenceId: "mushroom" });
    expect(game.cellAt(3, 3)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.cellAt(3, 4)).toMatchObject({ essenceId: "mushroom-sprout" });
    expect(game.cellCount()).toBe(7);
  });

  it("refuses to start with a custom card that breaks the creation rules", () => {
    const card = { id: "custom:bad", label: "Bad" };
    const cell = { x: 0, y: 0, familyId: "mushroom" };

    expect(() => createGame({ customCards: [{ ...card, cells: [] }] })).toThrow(
      "Custom card custom:bad is not valid: no-cell",
    );
    expect(() =>
      createGame({
        customCards: [{ ...card, cells: [{ ...cell, familyId: "fixture" }] }],
      }),
    ).toThrow("family-not-allowed");
    // Le poison est un pouvoir de fleur, pas de champignon.
    expect(() =>
      createGame({
        customCards: [
          { ...card, cells: [{ ...cell, powerIds: [POISON_POWER.id] }] },
        ],
      }),
    ).toThrow("power-not-allowed");
    expect(() =>
      createGame({
        customCards: [
          { ...card, cells: [{ ...cell, essenceId: "turning-mushroom" }] },
        ],
      }),
    ).toThrow("essence turning-mushroom is not open to card creation");
  });

  /** Une carte dont chaque cellule a sa famille, son essence ou son pouvoir. */
  const MIXED_CARD_GAME: GameConfig = {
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
      4 * CARD_COST.cell + CARD_COST.assignedEssence + CARD_COST.power;
    expect(game.costOf("custom:mixed")).toBe(cost);
    expect(game.hand().get("custom:mixed")).toMatchObject({
      // La carte prend la famille de sa première cellule.
      familyId: "mushroom",
      // Le motif de la carte marque la cellule qui porte le pouvoir.
      patternAnnotations: [{ x: 1, y: 0, label: POISON_POWER.glyph }],
    });
    expect(game.hand().get("custom:mixed")?.rulesText).toContain(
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
    expect(game.behaviorIdsAt(7, 6)).toEqual(["seed-range", poisonId]);
    for (const x of [6, 8, 9]) {
      expect(game.behaviorIdsAt(x, 6)).toEqual(["seed-range"]);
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

  it("plays the toxic bloom from the starting hand, each flower with its own powers", () => {
    const game = createGame({ initialHand: undefined });
    const duplication = DUPLICATION_POWER.behavior.id;
    const poison = POISON_POWER.behavior.id;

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
        "seed-range",
        duplication,
        poison,
      ]);
    }
    expect(game.cellAt(8, 8)).toMatchObject({ essenceId: "flora" });
    expect(game.behaviorIdsAt(8, 8)).toEqual(["seed-range", poison]);
    expect(game.cellAt(7, 8)).toBeNull();
    expect(game.cellAt(9, 8)).toBeNull();

    // Contrairement à la Spawn, elle reste en main une fois posée.
    expect(game.hand().has("flora:toxic-bloom")).toBe(true);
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

  it("deals each player the spawn card, a birth pattern card per family and the toxic bloom", () => {
    const game = createGame({ initialHand: undefined });
    const startingCards = [
      "fixture:spawn",
      "mushroom:mushroom-birth",
      "flora:flora-birth",
      "flora:toxic-bloom",
      "tree:tree-birth",
    ];

    for (const playerId of [DEFAULT_PLAYER_ID, THIRD_LOCAL_PLAYER_ID]) {
      expect(game.hand(playerId).cards.map(({ id }) => id)).toEqual(
        startingCards,
      );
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
    const game = createGame({ initialHand: undefined });
    const spawnCost = game.costOf("fixture:spawn");
    expect(spawnCost).toBe(CARD_COST.cell);

    // Sans portée préalable : la cellule tombe au centre de la grille 3×3.
    game.selectCard("fixture:spawn");
    game.clickCell(5, 5);
    expect(game.cellAt(6, 6)).toMatchObject({ essenceId: "fixture" });
    expect(game.cellCount()).toBe(1);
    expect(game.stamina()).toBe(100 - spawnCost);

    // Jouée, elle quitte la main de ce joueur seulement.
    expect(game.hand().has("fixture:spawn")).toBe(false);
    expect(game.hand(THIRD_LOCAL_PLAYER_ID).has("fixture:spawn")).toBe(true);
    game.frame();
    expect(game.selectedCardId()).toBeNull();
    game.selectCard("fixture:spawn");
    expect(game.selectedCardId()).toBeNull();

    // Les autres cartes se posent dans la portée ouverte, et restent en main.
    const { parents } = layoutBirthShape(DEFAULT_FAMILY_BIRTH_SHAPE.mushroom);
    game.selectCard("mushroom:mushroom-birth");
    game.clickCell(7, 5);
    expect(game.cellCount()).toBe(1 + parents.length);
    expect(game.hand().has("mushroom:mushroom-birth")).toBe(true);
    expect(game.selectedCardId()).toBe("mushroom:mushroom-birth");

    // Inerte : la cellule Fixture ne bouge pas au fil des cycles.
    game.advanceCycles(3);
    expect(game.cellAt(6, 6)).toMatchObject({ essenceId: "fixture" });
  });

  it("keeps the spawn card in hand when its placement is refused", () => {
    const game = createGame({
      initialHand: undefined,
      player: { initialStamina: 0 },
    });
    game.selectCard("fixture:spawn");

    // Pas assez de stamina.
    game.clickCell(5, 5);
    expect(game.cellCount()).toBe(0);
    expect(game.hand().has("fixture:spawn")).toBe(true);

    // Hors de la carte.
    game.world.resources.get(DevSettingsResource).cardStaminaCostsDisabled =
      true;
    game.clickCell(GRID.gridWidth - 1, GRID.gridHeight - 1);
    expect(game.cellCount()).toBe(0);
    expect(game.hand().has("fixture:spawn")).toBe(true);
    expect(game.selectedCardId()).toBe("fixture:spawn");

    game.clickCell(5, 5);
    expect(game.cellCount()).toBe(1);
    expect(game.hand().has("fixture:spawn")).toBe(false);
  });

  it("places a single-use card only once for two clicks in the same frame", () => {
    const game = createGame({ initialHand: undefined });
    game.selectCard("fixture:spawn");

    for (const x of [5, 10]) {
      game.platform.press(
        x * CELL_SIZE + CELL_SIZE / 2,
        5 * CELL_SIZE + CELL_SIZE / 2,
      );
    }
    game.frame();

    expect(game.cellCount()).toBe(1);
    expect(game.stamina()).toBe(100 - game.costOf("fixture:spawn"));
    expect(game.hand().has("fixture:spawn")).toBe(false);
  });

  it("only lets a player play the cards of their own hand", () => {
    const game = createGame({ initialHand: ["mushroom:start"] });
    const catalog = game.world.resources.get(CardCatalogResource);
    const cell = catalog.getCard("mushroom:cell")!;

    game.selectCard("mushroom:cell");
    expect(game.selectedCardId()).toBeNull();

    // La carte reçue devient jouable, pour ce joueur seulement.
    expect(game.hand().add(cell)).toBe(true);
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

    expect(game.hand().remove("mushroom:cell")).toBe(true);
    game.clickCell(6, 5);

    expect(game.selectedCardId()).toBeNull();
    expect(game.cellCount()).toBe(1);
    expect(game.hand().cards.map(({ id }) => id)).toEqual(["mushroom:start"]);
  });

  it("refuses to start with an unknown card in the initial hand", () => {
    expect(() => createGame({ initialHand: ["mushroom:ghost"] })).toThrow(
      "Unknown card in initial hand: mushroom:ghost",
    );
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
    const cost = 3 * CARD_COST.cell + CARD_COST.assignedEssence;
    expect(creator.cost).toBe(cost);

    emit("card-creator:validate", undefined);
    game.frame();

    expect(creator.isOpen).toBe(false);
    expect(game.hand().cards.map(({ id }) => id)).toEqual([
      "mushroom:start",
      "custom:1",
    ]);
    expect(game.hand(THIRD_LOCAL_PLAYER_ID).has("custom:1")).toBe(false);
    expect(game.hand().get("custom:1")).toMatchObject({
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
    game.frame();
    expect(game.hand().get("custom:2")).toMatchObject({
      familyId: "tree",
      staminaCost: CARD_COST.cell,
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
    const cost = 4 * CARD_COST.cell + CARD_COST.power;
    expect(creator.cost).toBe(cost);

    step("card-creator:validate", undefined);
    expect(game.hand().get("custom:1")).toMatchObject({ staminaCost: cost });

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

    // Le poison de la cellule agit : 10 dégâts par cycle sur ses voisines.
    const life = (x: number, y: number) =>
      game.world.requireComponent(
        game.world.resources
          .get(SpatialIndexResource)
          .getAt(x, y, GRID.gridWidth)!,
        VitalityComponentType,
      ).life;
    const before = life(7, 6);
    game.advanceCycles(1);
    expect(life(7, 6)).toBe(before - 10);
  });

  it("creates nothing while the card is incomplete, cancelled or never opened", () => {
    const game = createGame({ initialHand: ["mushroom:start"] });
    const creator = game.world.resources.get(CardCreatorResource);
    const emit = game.events.emit.bind(game.events);
    const handSize = () => game.hand().size;

    // Créateur fermé : les gestes sont ignorés.
    emit("card-creator:family", { familyId: "mushroom" });
    emit("card-creator:cell", { x: 0, y: 0 });
    emit("card-creator:validate", undefined);
    game.frame();
    expect(handSize()).toBe(1);

    // Sans famille, aucune cellule ne se pose : la validation ne fait rien.
    emit("card-creator:open", undefined);
    emit("card-creator:cell", { x: 0, y: 0 });
    emit("card-creator:power", { powerId: POISON_POWER.id });
    emit("card-creator:validate", undefined);
    game.frame();
    expect(creator.isOpen).toBe(true);
    expect(creator.cells).toEqual([]);
    expect(creator.selectedPowerIds).toEqual([]);
    expect(handSize()).toBe(1);

    // Une essence d'une autre famille, ou non assignable, est refusée.
    emit("card-creator:family", { familyId: "mushroom" });
    game.frame();
    emit("card-creator:essence", { essenceId: "flora" });
    emit("card-creator:essence", { essenceId: "turning-mushroom" });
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
    const { birth } = layoutBirthShape(DEFAULT_FAMILY_BIRTH_SHAPE.flora);
    const game = createGame({ gameData: { growthCycles: { flora: 2 } } });
    game.selectFamily("flora");
    game.selectCard("flora:start");
    game.clickCell(8, 6);
    game.selectCard("flora:flora-birth");
    game.clickCell(9, 5);
    const placed = game.cellCount();

    // Les parents poussent encore au cycle 1 : aucune naissance.
    game.advanceCycles(1);
    expect(game.cellCount()).toBe(placed);
    expect(game.cellAt(9 + birth.x, 5 + birth.y)).toBeNull();

    // Adultes au cycle 2, ils font naître la case vide.
    game.advanceCycles(1);
    expect(game.cellAt(9 + birth.x, 5 + birth.y)).toMatchObject({
      essenceId: "flora",
    });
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

    // Au cycle 10, le froid (< 25 °C) retire 10 points de vie au champignon.
    game.advanceCycles(1);
    expect(extraction.pendingUpdate).toMatchObject({
      kind: "delta",
      delta: { changedCells: [{ x: 5, y: 5, alive: true, lifeRatio: 0.9 }] },
    });
  });

  it("re-extracts the cells hurt or killed by a neighbour's effect", () => {
    const game = createGame();
    const extraction = game.world.resources.get(MapExtractionResource);
    game.selectFamily("flora");
    game.selectCard("flora:start");
    game.clickCell(8, 6);
    game.selectCard("flora:poison-flora");
    game.clickCell(9, 6);
    extraction.pendingUpdate = null;

    // Le poison retire 10 points de vie par cycle aux 8 cases voisines.
    game.advanceCycles(2);
    const update = extraction.pendingUpdate as MapRenderUpdate | null;
    expect(update?.kind).toBe("delta");
    const start =
      update?.kind === "delta"
        ? update.delta.changedCells.find(({ x, y }) => x === 8 && y === 6)
        : undefined;
    expect(start).toMatchObject({ alive: true, lifeRatio: 0.8 });

    extraction.pendingUpdate = null;
    game.advanceCycles(1);
    expect(extraction.pendingUpdate).toMatchObject({
      kind: "delta",
      delta: {
        changedCells: [{ x: 8, y: 6, alive: true, lifeRatio: 0.7 }],
      },
    });

    // À 0 point de vie, la case est extraite comme morte.
    extraction.pendingUpdate = null;
    game.advanceCycles(7);
    expect(game.cellAt(8, 6)).toBeNull();
    const last = extraction.pendingUpdate as MapRenderUpdate | null;
    expect(
      last?.kind === "delta"
        ? last.delta.changedCells.find(({ x, y }) => x === 8 && y === 6)
        : undefined,
    ).toMatchObject({ alive: false, lifeRatio: 0 });
  });

  it("releases every platform listener on destroy", () => {
    const { platform, runtime } = createGame();
    expect(platform.listenerCount).toBe(2);
    runtime.destroy();
    expect(platform.listenerCount).toBe(0);
  });
});
