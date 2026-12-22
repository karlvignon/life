import { defineFrameEvents } from "../../Core/Events/FrameEvents";

export type MapIntentMap = {
  /** Demande de vider la carte. */
  "map:clear": void;
};

export type MapFactMap = {
  /** La carte vient d'être vidée : plus aucune cellule ni modificateur. */
  "map:cleared": void;
};

/** Intentions adressées à Map, lues par ses seuls systèmes. */
export const MapUiEvents = defineFrameEvents<MapIntentMap>("map.ui-events");

/** Faits publiés par Map, émis par ses seuls systèmes. */
export const MapFacts = defineFrameEvents<MapFactMap>("map.facts");
