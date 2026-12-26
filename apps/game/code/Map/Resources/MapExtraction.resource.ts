import { defineResource } from "../../Core/ECS/ComponentType";
import type { TeamId } from "@/server/src/content/teams";
import type { MapRenderUpdate } from "../Types/Render.type";

/** État de la grille tel que le renderer l'a reçu en dernier. */
export interface MapExtractionState {
  /** Révision Map couverte par la dernière extraction ; -1 avant la première. */
  revision: number;
  /** Cycle couvert par la dernière extraction ; -1 avant la première. */
  cycle: number;
  gridWidth: number;
  gridHeight: number;
  teamColors: boolean;
  /** Équipe du joueur sélectionné : les autres sont dessinées en adverses. */
  selectedTeamId: TeamId | null;
  /** Mise à jour visuelle en attente, consommée par le système de rendu. */
  pendingUpdate: MapRenderUpdate | null;
}

export function emptyMapExtraction(): MapExtractionState {
  return {
    revision: -1,
    cycle: -1,
    gridWidth: -1,
    gridHeight: -1,
    teamColors: false,
    selectedTeamId: null,
    pendingUpdate: null,
  };
}

export const MapExtractionResource = defineResource<MapExtractionState>(
  "map.render-extraction",
);
