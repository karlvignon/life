import type { DevEvents } from "@/client/code/DevTools/Types/DevUI.type";
import type { DevUIViewData } from "@/client/code/DevTools/Utilities/DevUIViewData";
import type { ViewStore } from "../../Core/Utilities/ViewStore";

/** Mesures de la frame, telles que le panneau les écrit. */
export interface DevStatsViewModel {
  readonly fps: number;
  readonly averageRenderTimeMs: number;
}

/**
 * Ce que le panneau de debug lit et peut demander. Les mesures changent à
 * chaque frame, les réglages presque jamais : deux magasins, pour que seule
 * la ligne des mesures se redessine en continu.
 */
export interface DevToolsUi {
  readonly stats: ViewStore<DevStatsViewModel>;
  /** Les réglages ; ses mesures (`fps`, `averageRenderTimeMs`) ne sont pas à jour. */
  readonly settings: ViewStore<DevUIViewData>;
  readonly events: DevEvents;
}
