import type { CellOffset } from "@/shared/content/map/grid";
import type { PlayerId } from "@/shared/content/players";
import { defineFrameEvents } from "../../Core/Events/FrameEvents";

export type MapIntentMap = {
  /** Demande de vider la carte. */
  "map:clear": void;
  /**
   * Demande de poser le waypoint du joueur sur cette case, de l'y déplacer,
   * ou de le retirer (`null`).
   */
  "map:set-waypoint": {
    readonly playerId: PlayerId;
    readonly position: Readonly<CellOffset> | null;
  };
};

export type MapFactMap = {
  /** La carte vient d'être vidée : plus aucune cellule ni modificateur. */
  "map:cleared": void;
};

/** Intentions adressées à Map, lues par ses seuls systèmes. */
export const MapUiEvents = defineFrameEvents<MapIntentMap>("map.ui-events");

/** Faits publiés par Map, émis par ses seuls systèmes. */
export const MapFacts = defineFrameEvents<MapFactMap>("map.facts");
