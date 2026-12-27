import { defineFrameEvents } from "../../Core/Events/FrameEvents";
import type { PlayerEventMap } from "../Types/PlayerUi.type";

/** Intentions de l'interface du joueur, lues par `player.selection`. */
export const PlayerUiEvents =
  defineFrameEvents<PlayerEventMap>("player.ui-events");
