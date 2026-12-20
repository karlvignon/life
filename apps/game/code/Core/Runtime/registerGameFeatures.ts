import type { Application } from "pixi.js";
import { CardsSystem } from "../../Cards/main";
import { CARD_DEFINITIONS } from "@/shared/cards/Card.catalog";
import { BehaviorCatalog, registerPlantsFeature } from "../../Plants/main";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "../../Plants/Definitions/catalogs/builtinBehaviors";
import { toBehaviorDefinition } from "../../Plants/Definitions/behaviorDefinitionFactory";
import {
  ClearMapSystem,
  DespawnCellSystem,
  MapExtractionSystem,
  ModifierExpirationSystem,
  MapSystem,
  PlacementSystem,
  ResizeGridSystem,
  SpawnCellSystem,
  TileInfoExtractionSystem,
} from "../../Map/main";
import {
  BLUE_TEAM_ID,
  DEFAULT_PLAYER_ID,
  FOURTH_LOCAL_PLAYER_ID,
  PlayerSystem,
  RED_TEAM_ID,
  SECOND_LOCAL_PLAYER_ID,
  THIRD_LOCAL_PLAYER_ID,
  TeamRosterComponent,
  type PlayerConfig,
} from "../../Player/main";
import { SeasonSystem } from "../../Season/main";
import { WeatherSystem } from "../../Weather/main";
import { ControlsComponent } from "../Components/Controls.component";
import { GameCycleComponent } from "../Components/GameCycle.component";
import { GameStateComponent } from "../Components/GameState.component";
import { WeatherSnapshotResource } from "../Contracts/Cell.contract";
import { defineResource } from "../ECS/ComponentType";
import { SystemPhase } from "../ECS/System";
import { EventBus } from "../Infrastructure/EventBus";
import { DevUISystem } from "../Systems/DevUI.system";
import { GameCycleSystem } from "../Systems/GameCycle.system";
import { GameOptionsSystem } from "../Systems/GameOptions.system";
import type { GameEventMap } from "../Types/GameEvents.type";
import type { GameConfig } from "./GameConfig";
import type { GameRuntime } from "./GameRuntime";
import {
  DeltaTimeResource,
  DomainEventsResource,
  ApplicationResource,
  GameClockResource,
  GameStateResource,
  PixiRootsResource,
  RenderContextResource,
  ScreenSizeResource,
  SimulationSpeedResource,
} from "./RuntimeResources";

interface RegisteredGameFeatures {
  readonly eventBus: EventBus;
  readonly controls: ControlsComponent;
  readonly map: MapSystem;
  readonly teamRoster: TeamRosterComponent;
  readonly gameOptions: GameOptionsSystem;
  readonly cards: CardsSystem;
  readonly devUI: DevUISystem | null;
  readonly season: SeasonSystem;
  readonly weather: WeatherSystem;
  readonly player: PlayerSystem;
}

const RegisteredGameFeaturesResource = defineResource<RegisteredGameFeatures>(
  "runtime.registered-game-features",
);

/** Adaptateur temporaire des façades historiques vers le runtime ECS. */
export function registerGameFeatures(
  runtime: GameRuntime,
  app: Application,
  config: GameConfig,
): void {
  const eventBus = new EventBus();
  const gameState = new GameStateComponent(config.gameData);
  const controls = new ControlsComponent(config.controls);
  const playerConfigs = createLocalPlayerConfigs(config.player);
  const teamRoster = new TeamRosterComponent();
  teamRoster.registerPlayer(playerConfigs[0].id, BLUE_TEAM_ID);
  teamRoster.registerPlayer(playerConfigs[1].id, BLUE_TEAM_ID);
  teamRoster.registerPlayer(playerConfigs[2].id, RED_TEAM_ID);
  teamRoster.registerPlayer(playerConfigs[3].id, RED_TEAM_ID);

  const map = new MapSystem(app, config.map, teamRoster, runtime.world);
  map.setChunkRenderDebugEnabled(
    config.devOptions?.display.displayChunkRender ?? false,
  );
  const unsubscribeReproductibility = eventBus.on<
    GameEventMap["dev:reproductibility-map-changed"]
  >("dev:reproductibility-map-changed", ({ enabled }) => {
    map.setReproductibilityMapEnabled(enabled);
  });
  const unsubscribeSeedRange = eventBus.on<
    GameEventMap["dev:seed-range-map-changed"]
  >("dev:seed-range-map-changed", ({ enabled }) => {
    map.setSeedRangeMapEnabled(enabled);
  });
  const unsubscribeTeamColors = eventBus.on<
    GameEventMap["dev:team-colors-changed"]
  >("dev:team-colors-changed", ({ enabled }) => {
    map.setTeamColorsEnabled(enabled);
  });

  const weather = new WeatherSystem(eventBus);
  const gameOptions = new GameOptionsSystem(
    app,
    eventBus,
    config.gameOptions,
    weather.getSnapshot(),
  );
  const player = new PlayerSystem(
    app,
    gameState.staminaRecoveryPerSecond,
    playerConfigs,
    teamRoster,
  );
  map.setSeedRangePlayer(player.getPlayerId());
  const cards = new CardsSystem(app, eventBus, map, player, controls);
  cards.registerUiRootToIgnore(map.getUiRoot());
  cards.registerUiRootToIgnore(gameOptions.getUiRoot());
  cards.registerUiRootToIgnore(player.getUiRoot());
  const devUI = config.devOptions?.display.devUi
    ? new DevUISystem(app, eventBus, gameOptions.getSpeedSnapshot())
    : null;
  if (devUI) cards.registerUiRootToIgnore(devUI.getUiRoot());
  const season = new SeasonSystem(eventBus, config.season);
  const behaviorDefinitions = new Map(
    BUILTIN_BEHAVIOR_DEFINITIONS.map((definition) => [
      definition.id,
      definition,
    ]),
  );
  for (const definition of CARD_DEFINITIONS.flatMap(
    ({ behaviors }) => behaviors ?? [],
  )) {
    const converted = toBehaviorDefinition(definition);
    if (converted) behaviorDefinitions.set(converted.id, converted);
  }
  const plantsBehaviorCatalog = new BehaviorCatalog([
    ...behaviorDefinitions.values(),
  ]);

  const features: RegisteredGameFeatures = {
    eventBus,
    controls,
    map,
    teamRoster,
    gameOptions,
    cards,
    devUI,
    season,
    weather,
    player,
  };

  runtime
    .addResource(ApplicationResource, app)
    .addResource(ScreenSizeResource, {
      width: app.screen.width,
      height: app.screen.height,
    })
    .addResource(PixiRootsResource, {
      stage: app.stage,
      uiRoots: Object.freeze([
        map.getUiRoot(),
        gameOptions.getUiRoot(),
        player.getUiRoot(),
        cards.getUiRoot(),
        ...(devUI ? [devUI.getUiRoot()] : []),
      ]),
    })
    .addResource(GameStateResource, gameState)
    .addResource(GameClockResource, new GameCycleComponent())
    .addResource(SimulationSpeedResource, {
      stepsPerSecond: gameOptions.getSpeed(),
    })
    .addResource(WeatherSnapshotResource, weather.getSnapshot())
    .addResource(RenderContextResource, {
      application: app,
      stage: app.stage,
    })
    .addResource(RegisteredGameFeaturesResource, features)
    .addSystem(new ModifierExpirationSystem())
    .addSystem(new SpawnCellSystem())
    .addSystem(new DespawnCellSystem())
    .addSystem(new PlacementSystem())
    .addSystem(new ClearMapSystem())
    .addSystem(new ResizeGridSystem())
    .addSystem(new MapExtractionSystem())
    .addSystem(new TileInfoExtractionSystem())
    .addSystem({
      name: "game.input-update",
      phase: SystemPhase.Input,
      reads: [
        DeltaTimeResource,
        ApplicationResource,
        RegisteredGameFeaturesResource,
      ],
      writes: [ScreenSizeResource],
      execute: ({ world }) => {
        const dtMs = world.resources.get(DeltaTimeResource).milliseconds;
        const currentApp = world.resources.get(ApplicationResource);
        const screen = world.resources.get(ScreenSizeResource);
        screen.width = currentApp.screen.width;
        screen.height = currentApp.screen.height;
        const current = world.resources.get(RegisteredGameFeaturesResource);
        current.map.update(dtMs);
        current.player.update(dtMs);
      },
    })
    .addSystem({
      name: "game.sync-speed",
      phase: SystemPhase.PreSimulation,
      reads: [RegisteredGameFeaturesResource],
      writes: [SimulationSpeedResource],
      execute: ({ world }) => {
        world.resources.get(SimulationSpeedResource).stepsPerSecond =
          world.resources
            .get(RegisteredGameFeaturesResource)
            .gameOptions.getSpeed();
      },
    })
    .addSystem(new GameCycleSystem())
    .addSystem({
      name: "game.simulation-events",
      phase: SystemPhase.Simulation,
      after: ["core.game-clock"],
      reads: [RegisteredGameFeaturesResource],
      writes: [DomainEventsResource],
      execute: ({ world }) => {
        world.resources.get(DomainEventsResource).flush("simulation");
      },
    })
    .addSystem({
      name: "game.post-update",
      phase: SystemPhase.PostSimulation,
      reads: [RegisteredGameFeaturesResource],
      execute: ({ world }) => {
        const current = world.resources.get(RegisteredGameFeaturesResource);
        current.map.syncFromEcsWorld();
        current.devUI?.update();
      },
    })
    .addSystem({
      name: "game.render-extraction",
      phase: SystemPhase.RenderExtraction,
      reads: [RegisteredGameFeaturesResource],
      execute: ({ world }) => {
        const current = world.resources.get(RegisteredGameFeaturesResource);
        current.map.setSeedRangePlayer(current.player.getPlayerId());
      },
    })
    .addSystem({
      name: "game.render",
      phase: SystemPhase.Render,
      reads: [RegisteredGameFeaturesResource, RenderContextResource],
      execute: ({ world }) => {
        const current = world.resources.get(RegisteredGameFeaturesResource);
        const startedAt = performance.now();
        if (current.map.needsRender() || current.cards.needsRender()) {
          current.map.render();
          current.cards.render();
        }
        current.gameOptions.render();
        current.season.render();
        current.player.render();
        current.devUI?.render();
        current.devUI?.recordRenderTime(performance.now() - startedAt);
      },
    });

  registerPlantsFeature(runtime, {
    behaviorCatalog: plantsBehaviorCatalog,
    evolutionAfter: ["game.simulation-events"],
  });

  const unsubscribeCycle = runtime.world.resources
    .get(DomainEventsResource)
    .on("simulation:cycle-advanced", ({ cycle }) => {
      season.syncToCycle(cycle);
      map.prepareSimulationCycle(cycle, weather.getSnapshot());
    });

  runtime.addDisposable(() => {
    unsubscribeCycle();
    unsubscribeReproductibility();
    unsubscribeSeedRange();
    unsubscribeTeamColors();
    devUI?.destroy();
    season.destroy();
    weather.destroy();
    cards.destroy();
    player.destroy();
    map.destroy();
    teamRoster.destroy();
    gameOptions.destroy();
    eventBus.clear();
  });
}

function createLocalPlayerConfigs(
  primaryConfig: PlayerConfig = {},
): readonly (PlayerConfig & { id: string })[] {
  return Object.freeze([
    {
      ...primaryConfig,
      id: primaryConfig.id ?? DEFAULT_PLAYER_ID,
      label: primaryConfig.label ?? "Player 1",
    },
    { id: SECOND_LOCAL_PLAYER_ID, label: "Player 2" },
    { id: THIRD_LOCAL_PLAYER_ID, label: "Player 3" },
    { id: FOURTH_LOCAL_PLAYER_ID, label: "Player 4" },
  ]);
}
