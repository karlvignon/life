import type { TileInfoView } from "@/client/code/Map/Types/TileInfo.type";
import type { ViewStore } from "../../Core/Utilities/ViewStore";

/** Ce que l'interface de la carte lit : la case que le joueur survole. */
export interface MapUi {
  /** `null` : le pointeur n'est sur aucune case. */
  readonly tileInfo: ViewStore<Readonly<TileInfoView> | null>;
}
