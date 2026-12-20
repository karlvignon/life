import type { Container } from "pixi.js";
import { SimulationCycleResource } from "./Contracts/Cell.contract";
import { FrameEventQueue } from "./Events/FrameEventQueue";
import { Controls } from "./Resources/Controls.resource";
import {
  GameBalance,
  type GameDataConfig,
} from "./Resources/GameBalance.resource";
import { GameClock } from "./Resources/GameClock.resource";
import type { GameRuntime } from "./Runtime/GameRuntime";
import type { GamePlatform } from "./Runtime/Platform";
import {
  ControlsResource,
  createDevSettings,
  DevSettingsResource,
  FrameStatsResource,
  GameBalanceResource,
  GameClockResource,
  InputStateResource,
  PlatformResource,
  ScreenSizeResource,
  SimulationSpeedResource,
  StageResource,
  UiEventsResource,
  UiLayersResource,
  type DevSettings,
  type InputState,
} from "./Runtime/RuntimeResources";
import { isInsideUiLayer } from "./Rendering/UiLayer";
import { FrameEndSystem, RenderTimerSystem } from "./Systems/FrameEnd.system";
import { GameCycleSystem } from "./Systems/GameCycle.system";
import { InputSystem } from "./Systems/Input.system";
import type { GameControlsConfig } from "./Types/Controls.type";
import {
  DEFAULT_MAX_SPEED,
  DEFAULT_MIN_SPEED,
  DEFAULT_SPEED,
  type SimulationSpeedConfig,
} from "./Types/SimulationSpeed.type";

export interface CoreFeatureConfig {
  readonly simulation?: SimulationSpeedConfig;
  readonly gameData?: GameDataConfig;
  readonly controls?: GameControlsConfig;
  readonly devSettings?: Partial<DevSettings>;
}

/**
 * Installe les ressources de runtime partagées par toutes les features :
 * plateforme, entrées, horloge, vitesse et file d'intentions de l'interface.
 */
export function registerCoreFeature(
  runtime: GameRuntime,
  platform: GamePlatform,
  config: CoreFeatureConfig = {},
): void {
  const minimum = config.simulation?.minSpeed ?? DEFAULT_MIN_SPEED;
  const maximum = Math.max(
    minimum,
    config.simulation?.maxSpeed ?? DEFAULT_MAX_SPEED,
  );
  const initial = config.simulation?.initialSpeed ?? DEFAULT_SPEED;
  const input: InputState = {
    pointer: null,
    pointerPresses: [],
    keysPressed: [],
    keysHeld: new Set(),
  };
  const uiLayers = new Set<Container>();

  runtime
    .addResource(PlatformResource, platform)
    .addResource(StageResource, platform.stage)
    .addResource(UiLayersResource, uiLayers)
    .addResource(ScreenSizeResource, {
      ...platform.getScreenSize(),
      revision: 1,
    })
    .addResource(InputStateResource, input)
    .addResource(FrameStatsResource, {
      fps: 0,
      renderStartedAtMs: 0,
      lastRenderDurationMs: 0,
    })
    .addResource(UiEventsResource, new FrameEventQueue<object>())
    .addResource(SimulationSpeedResource, {
      stepsPerSecond: Math.min(maximum, Math.max(minimum, initial)),
      minimum,
      maximum,
    })
    .addResource(GameClockResource, new GameClock())
    .addResource(SimulationCycleResource, { current: 0 })
    .addResource(GameBalanceResource, new GameBalance(config.gameData))
    .addResource(ControlsResource, new Controls(config.controls))
    .addResource(DevSettingsResource, createDevSettings(config.devSettings))
    .addSystem(new InputSystem())
    .addSystem(new GameCycleSystem())
    .addSystem(new RenderTimerSystem())
    .addSystem(new FrameEndSystem());

  // Les événements discrets de l'hôte sont mis en file pour la phase Input.
  const offPointerDown = platform.onPointerDown((press) => {
    input.pointerPresses.push({
      button: press.button,
      x: press.x,
      y: press.y,
      overUi: isInsideUiLayer(press.target, uiLayers),
    });
  });
  const offKeyDown = platform.onKeyDown((code) => {
    input.keysPressed.push(code);
  });
  runtime.addDisposable(() => {
    offPointerDown();
    offKeyDown();
  });
}
