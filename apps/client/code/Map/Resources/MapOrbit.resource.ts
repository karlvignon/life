import { defineResource } from "../../Core/ECS/ComponentType";

/**
 * Ce qu'une caméra en orbite ajoute à `MapCamera` : elle tourne autour du
 * point visé, et glisse vers la case que le joueur désigne. Pur état de vue ;
 * absent d'un client dont la carte est à plat.
 */
export interface MapOrbit {
  /**
   * Angle de la caméra autour du point visé, en radians. À 0 elle regarde la
   * carte depuis le bas de la grille, comme une carte à plat ; il croît
   * quand elle part vers la droite.
   */
  yaw: number;
  /**
   * Point vers lequel la caméra glisse, en colonnes et en lignes comme
   * `MapCamera.centerX/centerY` ; `null` quand elle est arrivée.
   */
  glideTo: { readonly x: number; readonly y: number } | null;
  /**
   * La caméra a pris sa place de départ : face au point de départ du joueur,
   * dès que la carte est arrivée. Elle ne s'y remet plus ensuite.
   */
  framed: boolean;
}

export const MapOrbitResource = defineResource<MapOrbit>("map.orbit");
