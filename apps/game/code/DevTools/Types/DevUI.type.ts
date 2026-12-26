import type { EventEmitter } from "../../Core/Events/FrameEventQueue";

export interface DevOptions {
  display: {
    devUi: boolean;
    displayChunkRender: boolean;
  };
}

export type DevUIEventMap = {
  /** Ouvrir le panneau, ou le replier sous son en-tête. */
  "panel:toggle": { open: boolean };
  "speed:change": { normalized: number };
  "card-stamina-cost:toggle": { disabled: boolean };
  "reproductibility-map:toggle": { enabled: boolean };
  "seed-range-map:toggle": { enabled: boolean };
  "team-colors:toggle": { enabled: boolean };
  "weather-override:toggle": { enabled: boolean };
  "weather-override:wind-change": { windStrength: number };
  "weather-override:degrees-change": { degrees: number };
  /** Quitter la partie, pour retrouver l'écran des lobbies. */
  "game:leave": Record<string, never>;
};

export type DevEvents = EventEmitter<DevUIEventMap>;

export const MIN_OVERRIDE_WIND_STRENGTH = 0;
export const MAX_OVERRIDE_WIND_STRENGTH = 50;
export const MIN_OVERRIDE_DEGREES = -20;
export const MAX_OVERRIDE_DEGREES = 50;
