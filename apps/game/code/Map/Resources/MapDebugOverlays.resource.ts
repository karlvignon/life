import { defineResource } from "../../Core/ECS/ComponentType";
import type { ReproductibilityMapSnapshot } from "../Types/Render.type";

/** Overlays de diagnostic extraits du monde ; null quand l'overlay est coupé. */
export interface MapDebugOverlays {
  reproductibility: Readonly<ReproductibilityMapSnapshot> | null;
  /** Incrémenté à chaque remplacement du snapshot. */
  revision: number;
  sourceKey: string;
}

export const MapDebugOverlaysResource =
  defineResource<MapDebugOverlays>("map.debug-overlays");
