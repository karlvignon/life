import { FrameEventQueuesResource } from "./Events/FrameEvents";
import { Controls } from "./Resources/Controls.resource";
import { GameClock } from "./Resources/GameClock.resource";
import type { GameRuntime } from "./Runtime/GameRuntime";
import type { GamePlatform, HitTarget } from "./Runtime/Platform";
import {
  ControlsResource,
  FrameStatsResource,
  GameClockResource,
  InputStateResource,
  PlatformResource,
  ScreenSizeResource,
  SimulationSpeedResource,
  UiLayersResource,
  type InputState,
} from "./Runtime/RuntimeResources";
import {
  createDevSettings,
  DevSettingsResource,
  type DevSettings,
} from "./Contracts/DevSettings.contract";
import { SimulationControlEvents } from "./Contracts/Simulation.contract";
import { isInsideUiLayer } from "./Runtime/UiLayers";
import { FrameEndSystem, RenderTimerSystem } from "./Systems/FrameEnd.system";
import { GameCycleSystem } from "./Systems/GameCycle.system";
import { installSimulationStep } from "./Systems/SimulationStep.system";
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
  const uiLayers = new Set<HitTarget>();

  runtime
    .addResource(PlatformResource, platform)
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
    .addResource(FrameEventQueuesResource, new Set())
    .addResource(SimulationSpeedResource, {
      stepsPerSecond: Math.min(maximum, Math.max(minimum, initial)),
      minimum,
      maximum,
    })
    .addResource(GameClockResource, new GameClock())
    .addResource(ControlsResource, new Controls(config.controls))
    .addResource(DevSettingsResource, createDevSettings(config.devSettings))
    .addSystem(new InputSystem())
    .addSystem(new GameCycleSystem())
    .addSystem(new RenderTimerSystem())
    .addSystem(new FrameEndSystem());

  installSimulationStep(runtime);
  SimulationControlEvents.install(runtime.world);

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

export { CORE_SYSTEMS } from "./SystemNames";
export { installSimulationStep } from "./Systems/SimulationStep.system";
