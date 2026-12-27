import type { Container } from "pixi.js";
import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { ChunkRenderDebugRenderer } from "../Rendering/ChunkRenderDebug.renderer";
import type { ChunkRenderFlashes } from "../Rendering/ChunkRenderFlashes";
import type { MapRenderer } from "../Rendering/Map.renderer";
import type { ReproductibilityMapRenderer } from "../Rendering/ReproductibilityMap.renderer";
import type { SeedRangeRenderer } from "../Rendering/SeedRange.renderer";
import type { SporesRenderer } from "../Rendering/Spores.renderer";
import type { TileInfoRenderer } from "../Rendering/TileInfo.renderer";
import type { WaypointRenderer } from "../Rendering/Waypoint.renderer";

/** Objets PixiJS de la carte et mémoire de ce qui est déjà affiché. */
export interface MapView {
  readonly grid: MapRenderer;
  readonly tileInfoLayer: Container;
  readonly tileInfo: TileInfoRenderer;
  readonly spores: SporesRenderer;
  readonly waypoint: WaypointRenderer;
  readonly reproductibility: ReproductibilityMapRenderer;
  readonly seedRange: SeedRangeRenderer;
  readonly chunkDebug: ChunkRenderDebugRenderer;
  readonly chunkFlashes: ChunkRenderFlashes;
  renderedTileInfoRevision: number;
  renderedOverlaysRevision: number;
  renderedSporesRevision: number;
  renderedWaypointRevision: number;
  renderedSeedRangeRevision: number;
  renderedScreenRevision: number;
}

export const MapViewResource = defineResource<MapView>("map.view");

/** Calque au-dessus de la grille, dans son repère : aperçus de placement. */
export const MapOverlayLayerResource =
  defineResource<Container>("map.overlay-layer");
