import { defineFrameEvents } from "../../Core/Events/FrameEvents";
import type { CardIntentMap } from "../Types/CardUi.type";

/** Intentions de l'interface des cartes, lues par les systèmes d'entrée de Cards. */
export const CardUiEvents = defineFrameEvents<CardIntentMap>("cards.ui-events");
