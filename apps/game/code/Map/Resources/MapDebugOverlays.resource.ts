import { defineResource } from "../../Core/ECS/ComponentType";
import type {
  ReproductibilityMapSnapshot,
  SeedRangeMapSnapshot,
} from "../Types/Render.type";

/** Overlays de diagnostic extraits du monde ; null quand l'overlay est coupé. */
export interface MapDebugOverlays {
  reproductibility: Readonly<ReproductibilityMapSnapshot> | null;
  seedRange: Readonly<SeedRangeMapSnapshot> | null;
  /** Incrémenté à chaque remplacement d'un des deux snapshots. */
  revision: number;
  sourceKey: string;
}

export const MapDebugOverlaysResource =
  defineResource<MapDebugOverlays>("map.debug-overlays");
