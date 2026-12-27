import { defineResource } from "../../Core/ECS/ComponentType";

/** Caméra de la carte : pur état de vue, sans effet sur les données. */
export interface MapCamera {
  /**
   * Point de la carte visé au centre de l'écran, en colonnes et en lignes :
   * `MapDisplay.pitch` donne leur pas en pixels.
   */
  centerX: number;
  centerY: number;
  /** Agrandissement : à 1, une case a la taille `MapDisplay.cellSize`. */
  zoom: number;
}

export const MapCameraResource = defineResource<MapCamera>("map.camera");
