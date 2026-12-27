import { defineResource } from "../ECS/ComponentType";
import type { Controls } from "../Resources/Controls.resource";
import type { GamePlatform, HitTarget } from "./Platform";

/**
 * Ressources de runtime du client : la plateforme, l'écran et les entrées du
 * joueur local. L'autorité n'en a aucune.
 */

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
  /**
   * Déplacement du pointeur depuis la frame précédente, en pixels ; nul
   * quand il vient d'entrer sur la surface.
   */
  pointerMotion: { readonly x: number; readonly y: number };
  readonly pointerPresses: PointerPress[];
  /** Boutons du pointeur tenus au début de la frame (MouseEvent.button). */
  readonly buttonsHeld: Set<number>;
  /** Crans de molette tournés depuis la frame précédente (`onWheel`). */
  wheel: number;
  /** Codes clavier (KeyboardEvent.code) enfoncés depuis la frame précédente. */
  readonly keysPressed: string[];
  /** Codes clavier maintenus enfoncés au début de la frame. */
  readonly keysHeld: Set<string>;
}

/** Les entrées d'une frame où le joueur n'a encore rien fait. */
export function createInputState(): InputState {
  return {
    pointer: null,
    pointerMotion: { x: 0, y: 0 },
    pointerPresses: [],
    buttonsHeld: new Set(),
    wheel: 0,
    keysPressed: [],
    keysHeld: new Set(),
  };
}

export interface FrameStats {
  fps: number;
  renderStartedAtMs: number;
  lastRenderDurationMs: number;
}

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
export const ControlsResource = defineResource<Controls>("game.controls");

/**
 * Ce que le joueur demande à l'application elle-même, hors de la partie.
 * Un système y écrit ; l'application le lit après la frame.
 */
export interface SessionRequests {
  /** Quitter la partie en cours. */
  leave: boolean;
}

export const SessionRequestsResource = defineResource<SessionRequests>(
  "runtime.session-requests",
);
