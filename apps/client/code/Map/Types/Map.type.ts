import type { MapGridConfig } from "@/shared/content/map/mapGrid";

export type HorizontalAlign = "start" | "center" | "end";
export type VerticalAlign = "start" | "center" | "end";

export interface TileInfoUiLayoutConfig {
  /** Point d'ancrage normalisé dans le parent (0–1). */
  anchor: { x: number; y: number };
  horizontalAlign: HorizontalAlign;
  verticalAlign: VerticalAlign;
  margin?: { x: number; y: number };
  maxWidth?: number;
  maxHeight?: number;
}

export const DEFAULT_TILE_INFO_UI_LAYOUT: TileInfoUiLayoutConfig = {
  anchor: { x: 1, y: 0 },
  horizontalAlign: "end",
  verticalAlign: "start",
  margin: { x: 12, y: 12 },
  maxWidth: 248,
  maxHeight: 320,
};

/**
 * Comment le joueur regarde la carte : à plat, vue de dessus, ou depuis une
 * caméra qui tourne autour d'un point (`OrbitCameraInputSystem`).
 */
export type MapCameraKind = "flat" | "orbit";

export interface MapConfig extends MapGridConfig {
  /**
   * Taille d'une case dans le repère de `MapDisplay` : en pixels pour une
   * carte à plat, dans l'unité de la scène pour une carte en volume.
   */
  cellSize?: number;
  /** `flat` quand elle est absente. */
  camera?: MapCameraKind;
}

export interface MapViewConfig {
  tileInfoLayout?: TileInfoUiLayoutConfig;
}

export const DEFAULT_CELL_SIZE = 16;

/** Vitesse de déplacement de la caméra, en pixels écran par seconde. */
export const CAMERA_PAN_SPEED = 600;
/** Facteur de zoom appliqué par seconde de touche maintenue. */
export const CAMERA_ZOOM_RATE = 2;
export const CAMERA_MIN_ZOOM = 0.25;
export const CAMERA_MAX_ZOOM = 4;
