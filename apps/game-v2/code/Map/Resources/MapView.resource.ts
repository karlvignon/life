import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { CellsRenderer } from "../Rendering/Cells.renderer";
import type { GroundRenderer } from "../Rendering/Ground.renderer";
import type { ScoreLabels } from "../Rendering/ScoreLabels";
import type { SporesRenderer } from "../Rendering/Spores.renderer";
import type { TileFlashes } from "../Rendering/TileFlashes";
import type { WaypointRenderer } from "../Rendering/Waypoint.renderer";
import type { MapUi } from "../Types/MapUi.type";

/** Objets Three.js de la carte et mémoire de ce qui est déjà affiché. */
export interface MapView {
  /** Ce que l'interface de la carte lit. */
  readonly ui: MapUi;
  readonly ground: GroundRenderer;
  readonly cells: CellsRenderer;
  readonly spores: SporesRenderer;
  readonly waypoint: WaypointRenderer;
  /** Diagnostic : le score de reproductibilité écrit sur chaque plante. */
  readonly scores: ScoreLabels;
  /** Diagnostic : les cases que le rendu vient de réécrire. */
  readonly tileFlashes: TileFlashes;
  /**
   * Taille de la surface de jeu, en pixels, telle que `map.camera-render`
   * l'a vue en dernier : celle des points d'écran que la visée reçoit.
   */
  readonly screen: { width: number; height: number };
  renderedSporesRevision: number;
  renderedWaypointRevision: number;
  renderedSeedRangeRevision: number;
  renderedOverlaysRevision: number;
}

export const MapViewResource = defineResource<MapView>("map.view");
