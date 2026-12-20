import { defineResource } from "../../Core/ECS/ComponentType";
import type { TileInfoView } from "../Types/TileInfo.type";

export interface TileInfoExtractionState {
  view: Readonly<TileInfoView> | null;
  /** Incrémenté à chaque remplacement de `view`. */
  revision: number;
  /** Clé des entrées ayant produit `view`, pour éviter les recalculs. */
  sourceKey: string;
}

export const TileInfoExtractionResource =
  defineResource<TileInfoExtractionState>("map.tile-info-extraction");
