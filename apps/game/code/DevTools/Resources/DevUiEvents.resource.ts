import { defineFrameEvents } from "../../Core/Events/FrameEvents";
import type { DevUIEventMap } from "../Types/DevUI.type";

/** Intentions du panneau de debug, lues par `dev-tools.ui-input`. */
export const DevUiEvents = defineFrameEvents<DevUIEventMap>(
  "dev-tools.ui-events",
);
