import { defineResource } from "../ECS/ComponentType";
import type { Controls } from "../Resources/Controls.resource";
import type { GameClock } from "../Resources/GameClock.resource";
import type { GamePlatform, HitTarget } from "./Platform";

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

export interface FrameStats {
  fps: number;
  renderStartedAtMs: number;
  lastRenderDurationMs: number;
}

export const DeltaTimeResource =
  defineResource<DeltaTimeResourceValue>("runtime.delta-time");
export const PlatformResource =
  defineResource<GamePlatform>("runtime.platform");
/** Racines d'interface : un clic dessus n'atteint pas la carte. */
export const UiLayersResource =
  defineResource<Set<HitTarget>>("runtime.ui-layers");
export const ScreenSizeResource = defineResource<ScreenSize>(
  "runtime.screen-size",
);
export const InputStateResource = defineResource<InputState>(
  "runtime.input-state",
);
export const FrameStatsResource = defineResource<FrameStats>(
  "runtime.frame-stats",
);
export const SimulationSpeedResource =
  defineResource<SimulationSpeedResourceValue>("game.simulation-speed");
export const GameClockResource = defineResource<GameClock>("game.clock");
export const ControlsResource = defineResource<Controls>("game.controls");
