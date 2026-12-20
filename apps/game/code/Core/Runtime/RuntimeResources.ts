import type { Container } from "pixi.js";
import type { WeatherOverride } from "@/shared/contracts/Weather";
import { defineResource } from "../ECS/ComponentType";
import type { World } from "../ECS/World";
import type { FrameEventQueue } from "../Events/FrameEventQueue";
import type { Controls } from "../Resources/Controls.resource";
import type { GameBalance } from "../Resources/GameBalance.resource";
import type { GameClock } from "../Resources/GameClock.resource";
import type { GamePlatform } from "./Platform";

export interface DeltaTimeResourceValue {
  milliseconds: number;
}

export interface SimulationSpeedResourceValue {
  stepsPerSecond: number;
  readonly minimum: number;
  readonly maximum: number;
}

export interface ScreenSize {
  width: number;
  height: number;
  /** Incrémenté à chaque changement de dimensions. */
  revision: number;
}

export interface PointerState {
  readonly x: number;
  readonly y: number;
  /** Le pointeur survole un panneau d'interface plutôt que la carte. */
  readonly overUi: boolean;
}

export interface PointerPress {
  readonly button: number;
  readonly x: number;
  readonly y: number;
  /** Le clic a touché un panneau d'interface plutôt que la carte. */
  readonly overUi: boolean;
}

/** Entrées brutes de la frame courante, alimentées par la plateforme. */
export interface InputState {
  /** Position globale du pointeur, ou null hors de la surface de jeu. */
  pointer: PointerState | null;
  readonly pointerPresses: PointerPress[];
  /** Codes clavier (KeyboardEvent.code) enfoncés depuis la frame précédente. */
  readonly keysPressed: string[];
  /** Codes clavier maintenus enfoncés au début de la frame. */
  readonly keysHeld: Set<string>;
}

/** Réglages de débogage lus par les features, pilotés ou non par le DevUI. */
export interface DevSettings {
  cardStaminaCostsDisabled: boolean;
  reproductibilityMapEnabled: boolean;
  seedRangeMapEnabled: boolean;
  teamColorsEnabled: boolean;
  chunkRenderDebugEnabled: boolean;
  weatherOverride: Readonly<WeatherOverride> | null;
}

export function createDevSettings(
  overrides: Partial<DevSettings> = {},
): DevSettings {
  return {
    cardStaminaCostsDisabled: false,
    reproductibilityMapEnabled: false,
    seedRangeMapEnabled: false,
    teamColorsEnabled: false,
    chunkRenderDebugEnabled: false,
    weatherOverride: null,
    ...overrides,
  };
}

export interface FrameStats {
  fps: number;
  renderStartedAtMs: number;
  lastRenderDurationMs: number;
}

export const DeltaTimeResource =
  defineResource<DeltaTimeResourceValue>("runtime.delta-time");
export const PlatformResource =
  defineResource<GamePlatform>("runtime.platform");
export const StageResource = defineResource<Container>("runtime.stage");
/** Racines d'interface : un clic dessus n'atteint pas la carte. */
export const UiLayersResource =
  defineResource<Set<Container>>("runtime.ui-layers");
export const ScreenSizeResource = defineResource<ScreenSize>(
  "runtime.screen-size",
);
export const InputStateResource = defineResource<InputState>(
  "runtime.input-state",
);
export const FrameStatsResource = defineResource<FrameStats>(
  "runtime.frame-stats",
);
export const UiEventsResource =
  defineResource<FrameEventQueue<object>>("runtime.ui-events");
export const SimulationSpeedResource =
  defineResource<SimulationSpeedResourceValue>("game.simulation-speed");
export const GameClockResource = defineResource<GameClock>("game.clock");
export const GameBalanceResource = defineResource<GameBalance>("game.balance");
export const ControlsResource = defineResource<Controls>("game.controls");
export const DevSettingsResource =
  defineResource<DevSettings>("game.dev-settings");

/** Vue typée de la file d'intentions pour la table d'événements d'une feature. */
export function uiEvents<TEventMap extends object>(
  world: World,
): FrameEventQueue<TEventMap> {
  return world.resources.get(
    UiEventsResource,
  ) as unknown as FrameEventQueue<TEventMap>;
}
