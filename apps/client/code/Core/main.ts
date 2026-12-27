import {
  createSimulationStep,
  SimulationControlEvents,
  SimulationStepResource,
} from "./Contracts/Simulation.contract";
import { FrameEventQueuesResource } from "./Events/FrameEvents";
import type { GameRuntime } from "./Runtime/GameRuntime";
import { SimulationSpeedResource } from "./Runtime/RuntimeResources";
import { EventFlushSystem } from "./Systems/EventFlush.system";
import {
  DEFAULT_MAX_SPEED,
  DEFAULT_MIN_SPEED,
  DEFAULT_SPEED,
  type SimulationSpeedConfig,
} from "@/shared/content/simulationSpeed";
import {
  createDevSettings,
  DevSettingsResource,
  type DevSettings,
} from "./Contracts/DevSettings.contract";
import { Controls } from "./Resources/Controls.resource";
import {
  ControlsResource,
  FrameStatsResource,
  InputStateResource,
  PlatformResource,
  ScreenSizeResource,
  SessionRequestsResource,
  UiLayersResource,
  createInputState,
} from "./Runtime/ClientResources";
import type { GamePlatform, HitTarget } from "./Runtime/Platform";
import { isInsideUiLayer } from "./Runtime/UiLayers";
import { FrameEndSystem, RenderTimerSystem } from "./Systems/FrameEnd.system";
import { InputSystem } from "./Systems/Input.system";
import type { GameControlsConfig } from "./Types/Controls.type";

export interface CoreStateConfig {
  readonly simulation?: SimulationSpeedConfig;
}

/**
 * Part de Core que l'autorité et ses répliques ont toutes : les files
 * d'événements et leur vidage en fin de frame, la vitesse de simulation et
 * le pas courant. L'autorité les fait avancer ; une réplique les reçoit.
 */
export function installCoreState(
  runtime: GameRuntime,
  config: CoreStateConfig = {},
): void {
  const minimum = config.simulation?.minSpeed ?? DEFAULT_MIN_SPEED;
  const maximum = Math.max(
    minimum,
    config.simulation?.maxSpeed ?? DEFAULT_MAX_SPEED,
  );
  const initial = config.simulation?.initialSpeed ?? DEFAULT_SPEED;

  runtime
    .addResource(FrameEventQueuesResource, new Set())
    .addSystem(new EventFlushSystem())
    .addResource(SimulationSpeedResource, {
      stepsPerSecond: Math.min(maximum, Math.max(minimum, initial)),
      minimum,
      maximum,
    });
  if (!runtime.world.resources.has(SimulationStepResource)) {
    runtime.addResource(SimulationStepResource, createSimulationStep());
  }
  SimulationControlEvents.install(runtime.world);
}

export { CORE_SYSTEMS } from "./SystemNames";
export {
  applySimulationClock,
  type SimulationClockState,
} from "./Runtime/SimulationClock";

export interface CoreClientConfig {
  readonly controls?: GameControlsConfig;
  readonly devSettings?: Partial<DevSettings>;
}

/**
 * Part cliente de Core : la plateforme, l'écran, les entrées du joueur local
 * et ses réglages d'affichage. À appeler après `installCoreState`.
 */
export function registerCoreClient(
  runtime: GameRuntime,
  platform: GamePlatform,
  config: CoreClientConfig = {},
): void {
  const input = createInputState();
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
    .addResource(ControlsResource, new Controls(config.controls))
    .addResource(SessionRequestsResource, { leave: false })
    .addResource(DevSettingsResource, createDevSettings(config.devSettings))
    .addSystem(new InputSystem())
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
  const offWheel = platform.onWheel((notches) => {
    // Au-dessus d'un panneau, la molette fait défiler le panneau.
    if (!input.pointer?.overUi) input.wheel += notches;
  });
  runtime.addDisposable(() => {
    offPointerDown();
    offKeyDown();
    offWheel();
  });
}
