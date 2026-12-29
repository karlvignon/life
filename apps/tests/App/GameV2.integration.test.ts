import {
  Color,
  Matrix4,
  PerspectiveCamera,
  Scene,
  Vector3,
  type InstancedMesh,
} from "three";
import { afterEach, describe, expect, it } from "vitest";
import { GameClient } from "@/client/code/App/GameClient";
import type { GameConfig } from "@/client/code/App/GameConfig";
import {
  CardCatalogResource,
  CardUiEvents,
  type CardId,
  type CardIntentMap,
} from "@/client/code/Cards/main";
import { describePlayRejection } from "@/client/code/Cards/Utilities/presentPlayRejection";
import { selectedPlayerHand } from "@/client/code/Cards/Utilities/SelectedHand";
import {
  CellGridResource,
  CellSpatialResource,
} from "@/client/code/Core/Contracts/Cell.contract";
import { DevSettingsResource } from "@/client/code/Core/Contracts/DevSettings.contract";
import {
  selectedPlayer,
  TeamCatalogResource,
} from "@/client/code/Core/Contracts/Player.contract";
import { WeatherSnapshotResource } from "@/client/code/Core/Contracts/Weather.contract";
import { RecordingScheduler } from "@/client/code/Core/ECS/Testing/AccessRecorder";
import { World } from "@/client/code/Core/ECS/World";
import { FakePlatform } from "@/client/code/Core/Runtime/FakePlatform";
import { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import {
  HoveredGridCellResource,
  MapDebugOverlaysResource,
  MapOrbitResource,
  MapViewportResource,
} from "@/client/code/Map/main";
import {
  applyObjectives,
  ObjectivesResource,
} from "@/client/code/Objectives/main";
import { VICTORY_TITLE } from "@/client/code/Objectives/Utilities/MatchScore";
import { formatReproductibilityScore } from "@/client/code/Map/Utilities/ReproductibilityScore";
import { DEFAULT_PLAYER_ID } from "@/client/code/Player/Types/PlayerUi.type";
import { registerGamePresentation } from "@/game-v2/code/App/registerGamePresentation";
import { CardsViewResource } from "@/game-v2/code/Cards/Resources/CardsView.resource";
import type { Stage } from "@/game-v2/code/Core/view";
import { LootsViewResource } from "@/game-v2/code/Loots/view";
import { MapViewResource, plantSide } from "@/game-v2/code/Map/view";
import { CARD_DEFINITIONS } from "@/shared/content/cards/Card.catalog";
import { cardPowersOf, POISON_POWER } from "@/shared/content/cards/CardPower";
import { FLORA_CELL_CARD } from "@/shared/content/cards/Flora/cell.card";
import { LOOT_CARDS } from "@/shared/content/cards/Loot/loot.cards";
import {
  NO_GROWTH_CYCLES,
  type GrowthCyclesByFamily,
} from "@/shared/content/growth";
import { SimulationSpeedResource } from "@/client/code/Core/Runtime/RuntimeResources";
import { gridKindChoiceOf } from "@/shared/content/lobbyConfig";
import type { PickupLayout } from "@/shared/content/loots";
import type { GridKind } from "@/shared/content/map/grid";
import { SIMULATION_TICK_RATE } from "@/shared/content/simulationSpeed";
import { removePickup } from "@/server/src/engine/loots/loots";
import { LocalSession } from "../LocalSession";
import { SERVICE_COVERAGE } from "./serviceCoverage";

const SCREEN = { width: 1280, height: 800 };
/** Durée d'une frame à 60 images par seconde. */
const FRAME_MS = 1000 / 60;
const GRID = { gridWidth: 24, gridHeight: 18 };
/** Le point de départ du joueur : la caméra s'y place, sa portée l'entoure. */
const SPAWN = { x: 12, y: 9 };
/** Une case libre voisine du point de départ : dans sa portée de semis. */
const NEAR_SPAWN = { x: SPAWN.x + 1, y: SPAWN.y };
/** Une case de la carte loin de tout : hors de portée. */
const FAR_AWAY = { x: 1, y: 1 };

/** Main qu'une partie donne à chaque joueur, sans réglage. */
const STARTING_HAND = CARD_DEFINITIONS.filter(
  ({ inStartingHand }) => inStartingHand,
).map(({ id }) => id);

/** Une partie lancée avec le panneau de debug. */
const WITH_DEV_TOOLS = {
  devOptions: { display: { devUi: true, displayChunkRender: false } },
} satisfies GameConfig;
/** La même, qui montre en plus les cases que le rendu réécrit. */
const WITH_REWRITE_FLASHES = {
  devOptions: { display: { devUi: true, displayChunkRender: true } },
} satisfies GameConfig;

/** Ordonnanceurs des parties du test en cours, contrôlés à sa fin. */
const recordedSchedulers: RecordingScheduler[] = [];

// Chaque scénario vérifie au passage que les systèmes, ceux de l'affichage
// compris, ne touchent que ce qu'ils déclarent en `reads` / `writes`.
afterEach(() => {
  const undeclared = recordedSchedulers
    .splice(0)
    .flatMap((scheduler) =>
      scheduler.recorder.undeclaredAccesses(scheduler, SERVICE_COVERAGE),
    );
  expect([...new Set(undeclared)]).toEqual([]);
});

/**
 * Une partie entière vue par le client 3D, sans écran ni réseau : le client
 * commun, l'affichage de `apps/game-v2` monté sur une scène sans carte
 * graphique, et le moteur du serveur relié par une session locale. Rien n'est
 * dessiné ; tout le reste (visée par rayon, caméra, modèles de vue publiés)
 * est le chemin d'une vraie partie.
 */
function createGame(
  gridKind: GridKind,
  config: GameConfig = {},
  pickups?: PickupLayout,
  growthCycles: GrowthCyclesByFamily = NO_GROWTH_CYCLES,
) {
  const platform = new FakePlatform(SCREEN.width, SCREEN.height);
  const world = new World();
  const scheduler = new RecordingScheduler().attach(world);
  recordedSchedulers.push(scheduler);
  const session = new LocalSession({
    config: { ...GRID, gridKind: gridKindChoiceOf(gridKind) },
    match: {
      // Horloge arrêtée et stamina figée : le test avance le temps lui-même.
      simulation: {
        initialSpeed: 0,
        minSpeed: 0,
        maxSpeed: SIMULATION_TICK_RATE,
      },
      gameData: {
        staminaRecoveryPerCycle: 0,
        growthCycles,
      },
    },
    layout: {
      spawns: [{ playerId: DEFAULT_PLAYER_ID, ...SPAWN }],
      sacredTrees: [],
      pickups,
    },
  });
  const client = new GameClient(
    platform,
    { ...config, map: { cellSize: 1, camera: "orbit" } },
    session,
    new GameRuntime(world, scheduler),
  );
  const camera = new PerspectiveCamera(
    36,
    SCREEN.width / SCREEN.height,
    0.1,
    400,
  );
  const stage: Stage = { scene: new Scene(), camera, lightAround: () => {} };
  const ui = registerGamePresentation(client.runtime, stage, {}, client.config);
  // La première frame reçoit la partie ; la deuxième place la caméra face
  // au point de départ, maintenant que la carte est arrivée.
  client.frame(0);
  client.frame(0);

  const { display } = world.resources.get(MapViewportResource);
  /**
   * Le maillage qui porte la couleur des plantes de chaque forme : les
   * cubes, puis le premier des deux maillages de chaque forme dessinée par
   * le code. Le deuxième maillage de la carte est celui des fixtures.
   */
  const plantMeshes = (): InstancedMesh[] => {
    const [cubes, , ...shaped] =
      world.resources.get(MapViewResource).cells.pickables;
    return [cubes!, ...shaped.filter((_, at) => at % 2 === 0)];
  };
  const game = {
    platform,
    client,
    session,
    world,
    stage,
    ui,
    display,
    frame(dtMs = 0): void {
      client.frame(0);
      if (dtMs > 0) client.runtime.tick(dtMs);
    },
    /** La demande du joueur part au moteur, qui fait un pas et répond. */
    act(): void {
      client.frame(0);
      session.step();
      client.frame(0);
    },
    /** Point de l'écran où la caméra voit ce point de la scène. */
    screenPointOf(x: number, altitude: number, z: number) {
      const projected = new Vector3(x, altitude, z).project(camera);
      return {
        x: ((projected.x + 1) / 2) * SCREEN.width,
        y: ((1 - projected.y) / 2) * SCREEN.height,
      };
    },
    /** Point de l'écran où se voit le centre d'une case, au niveau du sol. */
    screenPointOfCell(cell: { x: number; y: number }) {
      const center = display.cellCenter(cell.x, cell.y);
      return game.screenPointOf(center.x, 0, center.y);
    },
    hoverCell(cell: { x: number; y: number }): void {
      platform.pointer = game.screenPointOfCell(cell);
      client.frame(0);
    },
    clickCell(cell: { x: number; y: number }, button = 0): void {
      const point = game.screenPointOfCell(cell);
      platform.press(point.x, point.y, button);
      game.act();
    },
    selectCard(cardId: CardId): void {
      CardUiEvents.of(world).emit("card:select", { cardId });
      client.frame(0);
    },
    hovered() {
      return world.resources.get(HoveredGridCellResource).position;
    },
    /** Vrai si la réplique du client porte une cellule sur cette case. */
    hasCellAt(cell: { x: number; y: number }): boolean {
      return (
        world.resources
          .get(CellSpatialResource)
          .getAt(
            cell.x,
            cell.y,
            world.resources.get(CellGridResource).width,
          ) !== undefined
      );
    },
    /** Nombre de plantes dessinées dans la scène, quelle que soit leur forme. */
    plantCount(): number {
      return plantMeshes().reduce((total, mesh) => total + mesh.count, 0);
    },
    /** Nombre de pastilles de comportements dans la scène. */
    behaviorBadges(): number {
      return world.resources.get(MapViewResource).cells.badges.count;
    },
    /** Les couleurs que portent les plantes, sans doublon. */
    plantColors(): string[] {
      const colors = new Set<string>();
      const color = new Color();
      for (const mesh of plantMeshes()) {
        for (let slot = 0; slot < mesh.count; slot += 1) {
          mesh.getColorAt(slot, color);
          colors.add(color.getHexString());
        }
      }
      return [...colors];
    },
    /** La taille de la seule plante de la scène. */
    plantSize(): number {
      const mesh = plantMeshes().find(({ count }) => count > 0)!;
      const matrix = new Matrix4();
      mesh.getMatrixAt(0, matrix);
      return new Vector3().setFromMatrixColumn(matrix, 1).length();
    },
    /** La couleur de la dalle d'une case. */
    slabColor(cell: { x: number; y: number }): string {
      const { ground } = world.resources.get(MapViewResource);
      const color = new Color();
      (ground.object as InstancedMesh).getColorAt(
        cell.y * world.resources.get(CellGridResource).width + cell.x,
        color,
      );
      return color.getHexString();
    },
  };
  return game;
}

describe.each(["square", "hex"] as const)(
  "a game seen through the 3D client (%s cells)",
  (gridKind) => {
    it("starts with the camera facing the player's spawn", () => {
      const game = createGame(gridKind);

      // Le point visé est au milieu de l'écran.
      const point = game.screenPointOfCell(SPAWN);
      expect(point.x).toBeCloseTo(SCREEN.width / 2);
      expect(point.y).toBeCloseTo(SCREEN.height / 2);
    });

    it("publishes the hand of the player for the interface", () => {
      const game = createGame(gridKind);
      const hand = selectedPlayerHand(game.world);

      const published = game.ui.cards.hand.get();

      expect(hand.cardIds).toEqual(STARTING_HAND);
      expect(published.cards.map(({ data }) => data.id)).toEqual(hand.cardIds);
      expect(published.selectedCardId).toBeNull();
      // Le joueur est entré avec ces cartes : aucune n'est à lui de retirer.
      expect(published.cards.every(({ own }) => !own)).toBe(true);
    });

    it("tells the interface which card is selected", () => {
      const game = createGame(gridKind);
      const cardId = STARTING_HAND[0]!;
      const cardsBefore = game.ui.cards.hand.get().cards;

      game.selectCard(cardId);
      game.frame();

      const published = game.ui.cards.hand.get();
      expect(published.selectedCardId).toBe(cardId);
      // La main n'a pas changé : ses cartes ne sont pas recalculées.
      expect(published.cards).toBe(cardsBefore);
    });

    it("aims at the cell the pointer sees on the ground", () => {
      const game = createGame(gridKind);

      game.hoverCell(NEAR_SPAWN);
      expect(game.hovered()).toEqual(NEAR_SPAWN);

      game.hoverCell(FAR_AWAY);
      expect(game.hovered()).toEqual(FAR_AWAY);
    });

    it("shows what the selected card would place on the aimed cell", () => {
      const game = createGame(gridKind);
      const { preview } = game.world.resources.get(CardsViewResource);
      game.hoverCell(NEAR_SPAWN);
      expect(preview.cubeCount).toBe(0);

      game.selectCard(STARTING_HAND[0]!);
      game.hoverCell(NEAR_SPAWN);

      expect(preview.cubeCount).toBeGreaterThan(0);
      expect(game.stage.scene.children).toContain(preview.object);
    });

    it("plays the selected card on the cell the player clicks", () => {
      const game = createGame(gridKind);
      const cubesBefore = game.plantCount();
      game.selectCard(STARTING_HAND[0]!);

      game.clickCell(NEAR_SPAWN);

      expect(game.hasCellAt(NEAR_SPAWN)).toBe(true);
      expect(game.plantCount()).toBeGreaterThan(cubesBefore);
      expect(game.ui.cards.notice.get()).toBeNull();
    });

    it("grows a plant between two cycles, at the pace of the game", () => {
      const game = createGame(
        gridKind,
        {},
        undefined,
        Object.fromEntries(
          Object.keys(NO_GROWTH_CYCLES).map((familyId) => [familyId, 3]),
        ),
      );
      const speed = game.world.resources.get(SimulationSpeedResource);
      game.selectCard(STARTING_HAND[0]!);
      game.clickCell(NEAR_SPAWN);
      expect(game.plantCount()).toBe(1);
      const born = game.plantSize();

      // En pause : le temps passe, la plante ne bouge pas.
      game.frame(1000);
      expect(game.plantSize()).toBeCloseTo(born);

      // Deux cycles par seconde : une demi-seconde mène au cycle suivant,
      // où elle a grandi ; à mi-chemin, elle est entre les deux tailles.
      speed.stepsPerSecond = 2;
      game.client.runtime.tick(250);
      const midway = game.plantSize();
      game.client.runtime.tick(250);
      const grown = game.plantSize();
      expect(grown).toBeGreaterThan(born);
      expect(midway).toBeCloseTo((born + grown) / 2);
      game.client.runtime.tick(250);
      expect(game.plantSize()).toBeCloseTo(grown);
    });

    it("aims at a plant through its cube, above its cell", () => {
      const game = createGame(gridKind);
      game.selectCard(STARTING_HAND[0]!);
      game.clickCell(NEAR_SPAWN);
      const center = game.display.cellCenter(NEAR_SPAWN.x, NEAR_SPAWN.y);
      // Le haut du cube : derrière lui, le sol est celui d'une autre case.
      const top = plantSide(game.display.cellSize, 1) * 0.9;

      game.platform.pointer = game.screenPointOf(center.x, top, center.y);
      game.frame();

      expect(game.hovered()).toEqual(NEAR_SPAWN);
    });

    it("tells the player why a card was refused, then forgets it", () => {
      const game = createGame(gridKind);
      game.selectCard(STARTING_HAND[0]!);

      game.clickCell(FAR_AWAY);

      expect(game.hasCellAt(FAR_AWAY)).toBe(false);
      expect(game.ui.cards.notice.get()).toEqual({
        text: describePlayRejection("OUT_OF_SEED_RANGE"),
        success: false,
      });

      // Une pose réussie efface le message.
      game.clickCell(NEAR_SPAWN);
      expect(game.ui.cards.notice.get()).toBeNull();
    });

    it("moves the camera to the clicked cell when no card is selected", () => {
      const game = createGame(gridKind);
      const orbit = game.world.resources.get(MapOrbitResource);

      game.clickCell(NEAR_SPAWN);

      expect(game.hasCellAt(NEAR_SPAWN)).toBe(false);
      expect(orbit.glideTo).not.toBeNull();
      // La caméra glisse, puis s'arrête face à la case.
      for (let frame = 0; frame < 600 && orbit.glideTo; frame += 1) {
        game.frame(FRAME_MS);
      }
      expect(orbit.glideTo).toBeNull();
      const point = game.screenPointOfCell(NEAR_SPAWN);
      expect(point.x).toBeCloseTo(SCREEN.width / 2);
      expect(point.y).toBeCloseTo(SCREEN.height / 2);
    });

    it("keeps the camera still when the click plays a card", () => {
      const game = createGame(gridKind);
      game.selectCard(STARTING_HAND[0]!);

      game.clickCell(NEAR_SPAWN);

      expect(game.world.resources.get(MapOrbitResource).glideTo).toBeNull();
    });

    it("tells the interface who plays, and what stamina a card costs", () => {
      const game = createGame(gridKind);
      const { player } = game.ui;
      const cardId = STARTING_HAND[0]!;
      const cost = game.world.resources
        .get(CardCatalogResource)
        .getCard(cardId)!.staminaCost;
      // La session locale incarne tout l'effectif : le sélecteur le propose.
      expect(player.options.map(({ id }) => id)).toEqual(
        game.session.playerIds,
      );
      expect(player.selectedPlayerId.get()).toBe(DEFAULT_PLAYER_ID);
      const before = player.stamina.get();

      game.selectCard(cardId);
      game.clickCell(NEAR_SPAWN);

      expect(cost).toBeGreaterThan(0);
      expect(player.stamina.get()).toEqual({
        current: before.current - cost,
        maximum: before.maximum,
      });
    });

    it("hands the mouse to another player when the interface asks", () => {
      const game = createGame(gridKind);
      const other = game.session.playerIds[1]!;

      game.ui.player.events.emit("player:select", { playerId: other });
      game.frame();

      expect(game.ui.player.selectedPlayerId.get()).toBe(other);
      expect(game.ui.cards.hand.get().cards.map(({ data }) => data.id)).toEqual(
        selectedPlayerHand(game.world).cardIds,
      );
    });

    it("publishes the weather of the current cycle", () => {
      const game = createGame(gridKind);

      expect(game.ui.weather.weather.get()).toBe(
        game.world.resources.get(WeatherSnapshotResource),
      );
    });

    it("publishes the scores, then the end of the match as the player sees it", () => {
      const game = createGame(gridKind);
      const { objectives } = game.ui;
      const goal =
        game.world.resources.get(ObjectivesResource).sacredTreesToWin;
      const { teamId } = selectedPlayer(game.world);
      expect(goal).not.toBeNull();
      expect(objectives.scoreboard.get()?.goal).toBe(goal);
      expect(
        objectives.scoreboard.get()?.lines.map(({ points }) => points),
      ).toEqual(objectives.scoreboard.get()?.lines.map(() => 0));
      expect(objectives.banner.get()).toBeNull();
      const shown = objectives.scoreboard.get();

      // Rien n'a changé : l'interface n'est pas réveillée.
      game.frame();
      expect(objectives.scoreboard.get()).toBe(shown);

      // Ce que le serveur enverrait à la victoire de l'équipe du joueur.
      applyObjectives(game.world, {
        points: [{ playerId: DEFAULT_PLAYER_ID, points: goal! }],
        winnerTeamId: teamId,
      });
      game.client.runtime.tick(0);

      expect(
        objectives.scoreboard
          .get()
          ?.lines.find((line) => line.teamId === teamId)?.points,
      ).toBe(goal);
      expect(objectives.banner.get()?.title).toBe(VICTORY_TITLE);
    });

    it("describes the cell under the pointer", () => {
      const game = createGame(gridKind);
      const { tileInfo } = game.ui.map;
      expect(tileInfo.get()).toBeNull();

      game.hoverCell(SPAWN);
      expect(tileInfo.get()).toMatchObject({
        ...SPAWN,
        cell: { playerId: DEFAULT_PLAYER_ID },
      });

      game.hoverCell(NEAR_SPAWN);
      expect(tileInfo.get()).toMatchObject({ ...NEAR_SPAWN, cell: null });

      game.platform.pointer = null;
      game.frame();
      expect(tileInfo.get()).toBeNull();
    });

    it("lets the player draw a card, and puts it in their hand", () => {
      const game = createGame(gridKind);
      const { creator, events, hand } = game.ui.cards;
      const ask = <Intent extends keyof CardIntentMap>(
        intent: Intent,
        payload: CardIntentMap[Intent],
      ) => {
        events.emit(intent, payload);
        game.frame();
      };
      expect(creator.get()).toBeNull();

      ask("card-creator:open", undefined);
      // La grille de création a la forme des cases de la partie.
      expect(creator.get()).toMatchObject({
        mode: "create",
        gridKind,
        cells: [],
        canCreate: false,
      });

      ask("card-creator:family", { familyId: creator.get()!.families[0]!.id });
      ask("card-creator:cell", { x: 2, y: 2 });
      expect(creator.get()).toMatchObject({
        cells: [{ x: 2, y: 2 }],
        canCreate: true,
      });

      events.emit("card-creator:validate", undefined);
      game.act();

      expect(creator.get()).toBeNull();
      const created = hand.get().cards.slice(STARTING_HAND.length);
      expect(created).toHaveLength(1);
      // Une carte créée pendant la partie : le joueur peut la retirer.
      expect(created[0]).toMatchObject({ own: true, editable: true });
      expect(created[0]!.data.pattern.gridKind).toBe(gridKind);
    });

    it("shows the powers of a plant over it, and nothing over a plant without any", () => {
      const game = createGame(gridKind);
      const { events, hand } = game.ui.cards;
      const ask = <Intent extends keyof CardIntentMap>(
        intent: Intent,
        payload: CardIntentMap[Intent],
      ) => {
        events.emit(intent, payload);
        game.frame();
      };
      // Deux cartes de suite coûtent plus que l'endurance d'un joueur.
      game.session.send({
        kind: "set-rules",
        rules: { staminaCostsDisabled: true },
      });
      ask("card-creator:open", undefined);
      ask("card-creator:family", { familyId: "flora" });
      ask("card-creator:power", { powerId: POISON_POWER.id });
      ask("card-creator:cell", { x: 2, y: 2 });
      events.emit("card-creator:validate", undefined);
      game.act();
      const drawn = hand.get().cards.at(-1)!.data;
      // La carte annonce déjà l'icône que la plante montrera.
      expect(drawn.powerLegend.map(({ display }) => display)).toEqual([
        POISON_POWER.behavior.display,
      ]);

      game.selectCard(STARTING_HAND[0]!);
      game.clickCell(NEAR_SPAWN);
      expect(game.plantCount()).toBe(1);
      expect(game.behaviorBadges()).toBe(0);

      game.selectCard(drawn.id);
      game.clickCell({ x: NEAR_SPAWN.x + 1, y: NEAR_SPAWN.y });
      expect(game.plantCount()).toBe(2);
      expect(game.behaviorBadges()).toBe(1);
    });

    it("shows a pickup until a plant of the player gets it, then the card won", () => {
      const other = { x: NEAR_SPAWN.x, y: NEAR_SPAWN.y + 2 };
      const game = createGame(
        gridKind,
        {},
        {
          sites: [
            { ...NEAR_SPAWN, kind: "stepOn" },
            { ...other, kind: "surround" },
          ],
          seed: 3,
        },
      );
      const { object } = game.world.resources.get(LootsViewResource).pickups;
      const { hand, notice } = game.ui.cards;
      expect(object.children).toHaveLength(2);
      expect(game.stage.scene.children).toContain(object);
      game.hoverCell(NEAR_SPAWN);
      expect(game.ui.map.tileInfo.get()?.pickup).toBe("stepOn");

      game.selectCard(STARTING_HAND[0]!);
      game.clickCell(NEAR_SPAWN);

      expect(object.children).toHaveLength(1);
      expect(game.ui.map.tileInfo.get()?.pickup).toBeNull();
      const won = hand.get().cards.slice(STARTING_HAND.length);
      expect(won).toHaveLength(1);
      expect(won[0]!.data).toMatchObject({ loot: true, consumable: true });
      expect(notice.get()?.success).toBe(true);

      // Un pickup qui part d'une case restée vide quitte aussi l'infobulle.
      game.hoverCell(other);
      expect(game.ui.map.tileInfo.get()?.pickup).toBe("surround");
      const { loots } = game.session.engine.state;
      removePickup(loots, [...loots.pickups.keys()][0]!);
      game.act();
      expect(object.children).toEqual([]);
      expect(game.ui.map.tileInfo.get()?.pickup).toBeNull();
    });

    it("gives a power to a living plant with a behavior card", () => {
      const game = createGame(gridKind);
      const { hand, notice } = game.ui.cards;
      const card = LOOT_CARDS.find(
        ({ graft, familyId }) =>
          graft?.powerId === POISON_POWER.id && familyId === "flora",
      )!;
      const player = [...game.session.engine.state.players.values()][0]!;
      player.hand.push(card.id);
      game.session.send({
        kind: "set-rules",
        rules: { staminaCostsDisabled: true },
      });
      game.act();
      const isInHand = () =>
        hand.get().cards.some(({ data }) => data.id === card.id);
      expect(isInHand()).toBe(true);

      // Visée : un anneau, rien qui se poserait. Une case vide est refusée.
      const { preview } = game.world.resources.get(CardsViewResource);
      game.selectCard(card.id);
      game.hoverCell(NEAR_SPAWN);
      expect(preview.ringColor).toBe(POISON_POWER.behavior.display.color);
      expect(preview.cubeCount).toBe(0);
      game.clickCell(NEAR_SPAWN);
      expect(notice.get()?.success).toBe(false);
      expect(isInHand()).toBe(true);
      expect(game.plantCount()).toBe(0);

      game.selectCard(FLORA_CELL_CARD.id);
      game.clickCell(NEAR_SPAWN);
      expect(game.plantCount()).toBe(1);
      expect(game.behaviorBadges()).toBe(0);

      game.selectCard(card.id);
      game.clickCell(NEAR_SPAWN);
      expect(game.plantCount()).toBe(1);
      expect(game.behaviorBadges()).toBe(1);
      expect(isInHand()).toBe(false);
    });

    it("has no debug panel unless the game is launched with one", () => {
      expect(createGame(gridKind).ui.devTools).toBeNull();
      expect(createGame(gridKind, WITH_DEV_TOOLS).ui.devTools).not.toBeNull();
    });

    it("folds the debug panel, and opens it again, on request", () => {
      const game = createGame(gridKind, WITH_DEV_TOOLS);
      const { settings, events } = game.ui.devTools!;
      expect(settings.get().open).toBe(true);

      events.emit("panel:toggle", { open: false });
      game.frame();
      expect(settings.get().open).toBe(false);

      events.emit("panel:toggle", { open: true });
      game.frame();
      expect(settings.get().open).toBe(true);
    });

    it("gives behavior cards from the debug panel, and takes them back", () => {
      const game = createGame(gridKind, WITH_DEV_TOOLS);
      const { settings, events } = game.ui.devTools!;
      const given = () =>
        game.ui.cards.hand.get().cards.slice(STARTING_HAND.length);
      const { behaviors } = settings.get();
      expect(behaviors.map(({ power }) => power.id)).toEqual(
        cardPowersOf(gridKind).map(({ id }) => id),
      );
      const { cardId } = behaviors.find(
        ({ power }) => power.id === POISON_POWER.id,
      )!;
      events.emit("card-stamina-cost:toggle", { disabled: true });
      events.emit("behaviors:capacity", { capacity: 2 });
      events.emit("behavior:give", { cardId });
      events.emit("behavior:give", { cardId });
      events.emit("behavior:give", { cardId });
      game.act();

      expect(settings.get().behaviorCapacity).toBe(2);
      expect(given()).toHaveLength(3);
      for (const { data } of given()) {
        expect(data.capacity).toBe(2);
        expect(data.graft?.power.id).toBe(POISON_POWER.id);
      }

      const [removed, played, kept] = given().map(({ data }) => data.id);
      events.emit("behavior:remove", { cardId: removed! });
      game.act();
      expect(given().map(({ data }) => data.id)).toEqual([played, kept]);

      // Jouée à côté de la plante : la zone l'atteint, une seule carte part.
      game.selectCard(FLORA_CELL_CARD.id);
      game.clickCell(NEAR_SPAWN);
      expect(game.behaviorBadges()).toBe(0);
      game.selectCard(played!);
      game.clickCell({ x: NEAR_SPAWN.x, y: NEAR_SPAWN.y - 1 });
      expect(game.ui.cards.notice.get()).toBeNull();
      expect(game.behaviorBadges()).toBe(1);
      expect(given().map(({ data }) => data.id)).toEqual([kept]);
    });

    it("folds the behaviors apart from the settings", () => {
      const game = createGame(gridKind, WITH_DEV_TOOLS);
      const { settings, events } = game.ui.devTools!;

      events.emit("behaviors:toggle", { open: false });
      game.frame();
      expect(settings.get()).toMatchObject({
        open: true,
        behaviorsOpen: false,
      });
    });

    it("wakes the settings of the debug panel only when one of them changes", () => {
      const game = createGame(gridKind, WITH_DEV_TOOLS);
      const { settings, stats, events } = game.ui.devTools!;
      const before = settings.get();
      let woken = 0;
      settings.subscribe(() => (woken += 1));

      // Les mesures de frame changent ; les réglages, non.
      game.platform.fps = 48;
      for (let frame = 0; frame < 10; frame += 1) game.frame(FRAME_MS);
      expect(stats.get().fps).toBe(48);
      expect(settings.get()).toBe(before);
      expect(woken).toBe(0);

      events.emit("team-colors:toggle", { enabled: true });
      game.frame();
      expect(settings.get().teamColorsEnabled).toBe(true);
      expect(woken).toBe(1);
    });

    it("changes the speed of the game from the debug panel", () => {
      const game = createGame(gridKind, WITH_DEV_TOOLS);
      const { settings, events } = game.ui.devTools!;
      expect(settings.get().speed).toEqual({ value: 0, normalized: 0 });

      events.emit("speed:change", { normalized: 1 });
      game.act();

      expect(settings.get().speed).toEqual({
        value: SIMULATION_TICK_RATE,
        normalized: 1,
      });
    });

    it("forces the weather from the debug panel", () => {
      const game = createGame(gridKind, WITH_DEV_TOOLS);
      const { settings, events } = game.ui.devTools!;
      expect(settings.get().weatherOverrideEnabled).toBe(false);

      events.emit("weather-override:toggle", { enabled: true });
      events.emit("weather-override:wind-change", { windStrength: 1 });
      game.act();

      expect(settings.get().weatherOverrideEnabled).toBe(true);
      expect(settings.get().windStrength.normalized).toBe(1);
      // La météo affichée au joueur est celle qu'on a forcée.
      expect(game.ui.weather.weather.get().windStrength).toBe(
        settings.get().windStrength.value,
      );
    });

    it("makes cards free from the debug panel", () => {
      const game = createGame(gridKind, WITH_DEV_TOOLS);
      const { settings, events } = game.ui.devTools!;
      expect(settings.get().cardStaminaCostsDisabled).toBe(false);

      events.emit("card-stamina-cost:toggle", { disabled: true });
      game.act();

      expect(settings.get().cardStaminaCostsDisabled).toBe(true);
    });

    it("writes the reproductibility score of every plant on it, on request", () => {
      const game = createGame(gridKind, WITH_DEV_TOOLS);
      const { scores } = game.world.resources.get(MapViewResource);
      const { events } = game.ui.devTools!;
      game.selectCard(STARTING_HAND[0]!);
      game.clickCell(NEAR_SPAWN);
      expect(scores.glyphCount).toBe(0);

      events.emit("reproductibility-map:toggle", { enabled: true });
      game.frame();

      const scored = game.world.resources.get(MapDebugOverlaysResource)
        .reproductibility!.livingCells;
      expect(scored.length).toBeGreaterThan(0);
      expect(scores.glyphCount).toBe(
        scored.reduce(
          (sum, { score }) => sum + formatReproductibilityScore(score).length,
          0,
        ),
      );
      expect(scores.object.visible).toBe(true);
      expect(game.stage.scene.children).toContain(scores.object);

      events.emit("reproductibility-map:toggle", { enabled: false });
      game.frame();
      expect(scores.glyphCount).toBe(0);
      expect(scores.object.visible).toBe(false);
    });

    it("paints the plants in the colour of their team, on request", () => {
      const game = createGame(gridKind, WITH_DEV_TOOLS);
      const { events } = game.ui.devTools!;
      game.selectCard(STARTING_HAND[0]!);
      game.clickCell(NEAR_SPAWN);
      const team = game.world.resources
        .get(TeamCatalogResource)
        .get(selectedPlayer(game.world).teamId)!;
      const teamColor = new Color(team.color).getHexString();
      const familyColors = game.plantColors();
      expect(familyColors).not.toContain(teamColor);

      events.emit("team-colors:toggle", { enabled: true });
      game.frame();
      expect(game.plantColors()).toEqual([teamColor]);

      events.emit("team-colors:toggle", { enabled: false });
      game.frame();
      expect(game.plantColors()).toEqual(familyColors);
    });

    it("flashes the tiles it has just rewritten, when launched to show them", () => {
      const game = createGame(gridKind, WITH_REWRITE_FLASHES);
      const { tileFlashes } = game.world.resources.get(MapViewResource);
      // La carte reçue au départ a fini de clignoter.
      game.frame(1000);
      expect(tileFlashes.size).toBe(0);
      const untouched = game.slabColor(FAR_AWAY);

      game.selectCard(STARTING_HAND[0]!);
      game.clickCell(NEAR_SPAWN);
      const flashing = game.slabColor(NEAR_SPAWN);

      expect(tileFlashes.size).toBeGreaterThan(0);
      expect(game.slabColor(FAR_AWAY)).toBe(untouched);

      // Rien d'autre ne change que le temps : l'éclat s'éteint, et la dalle
      // retrouve la teinte qu'elle a sous lui.
      game.frame(1000);
      expect(tileFlashes.size).toBe(0);
      expect(game.slabColor(NEAR_SPAWN)).not.toBe(flashing);
      game.platform.pointer = null;
      game.frame();
      // Celle d'une case occupée à portée de semis, comme le point de départ.
      expect(game.slabColor(NEAR_SPAWN)).toBe(game.slabColor(SPAWN));
    });

    it("puts out the flashes at once when the setting is switched off", () => {
      const game = createGame(gridKind, WITH_REWRITE_FLASHES);
      const { tileFlashes } = game.world.resources.get(MapViewResource);
      game.frame(1000);
      game.selectCard(STARTING_HAND[0]!);
      game.clickCell(NEAR_SPAWN);
      const flashing = game.slabColor(NEAR_SPAWN);
      expect(tileFlashes.size).toBeGreaterThan(0);

      game.world.resources.get(DevSettingsResource).chunkRenderDebugEnabled =
        false;
      game.frame();

      expect(tileFlashes.size).toBe(0);
      expect(game.slabColor(NEAR_SPAWN)).not.toBe(flashing);
    });

    it("flashes no tile in a game that was not launched to show them", () => {
      const game = createGame(gridKind, WITH_DEV_TOOLS);
      const { tileFlashes } = game.world.resources.get(MapViewResource);
      const atRest = game.slabColor(FAR_AWAY);

      game.selectCard(STARTING_HAND[0]!);
      game.clickCell(NEAR_SPAWN);

      expect(tileFlashes.size).toBe(0);
      expect(game.slabColor(FAR_AWAY)).toBe(atRest);
    });

    it("leaves the game from the debug panel", () => {
      const game = createGame(gridKind, WITH_DEV_TOOLS);
      expect(game.client.leaveRequested).toBe(false);

      game.ui.devTools!.events.emit("game:leave", {});
      game.frame();

      expect(game.client.leaveRequested).toBe(true);
    });

    it("removes everything it drew when the game ends", () => {
      const game = createGame(gridKind);
      expect(game.stage.scene.children.length).toBeGreaterThan(0);

      game.client.destroy();

      expect(game.stage.scene.children).toEqual([]);
    });
  },
);
