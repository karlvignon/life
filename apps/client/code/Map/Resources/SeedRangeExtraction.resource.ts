import { defineResource } from "../../Core/ECS/ComponentType";
import type { SeedRangeSnapshot } from "../Types/Render.type";

/** Portée de semis à dessiner ; vide sans joueur sélectionné. */
export interface SeedRangeExtraction {
  snapshot: SeedRangeSnapshot;
  /** Incrémenté à chaque remplacement de `snapshot`. */
  revision: number;
  sourceKey: string;
}

export const SeedRangeExtractionResource = defineResource<SeedRangeExtraction>(
  "map.seed-range-extraction",
);

export function emptySeedRangeExtraction(): SeedRangeExtraction {
  return {
    snapshot: { freeCells: [], occupiedCells: [] },
    revision: 0,
    sourceKey: "",
  };
}
