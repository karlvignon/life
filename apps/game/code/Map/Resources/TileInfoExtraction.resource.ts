import { defineResource } from "../../Core/ECS/ComponentType";
import type { LivingCellSnapshot } from "../Types/LivingCell.type";

export interface TileInfoExtractionState {
  snapshot: Readonly<LivingCellSnapshot> | null;
}

export const TileInfoExtractionResource =
  defineResource<TileInfoExtractionState>("map.tile-info-extraction");
