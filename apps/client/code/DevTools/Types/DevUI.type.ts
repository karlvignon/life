import type { CardId } from "@/shared/content/cards/Card.type";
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
  /** Idem, pour la liste des behaviors. */
  "behaviors:toggle": { open: boolean };
  /** Capacité des cartes behavior que le panneau donnera. */
  "behaviors:capacity": { capacity: number };
  /** Mettre un exemplaire de cette carte behavior dans la main du joueur. */
  "behavior:give": { cardId: CardId };
  /** Retirer cette carte behavior de la main du joueur. */
  "behavior:remove": { cardId: CardId };
  "speed:change": { normalized: number };
  "card-stamina-cost:toggle": { disabled: boolean };
  "reproductibility-map:toggle": { enabled: boolean };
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
