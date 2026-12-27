import { createUiLayer, StageResource } from "../Core/view";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { ChunkRenderDebugRenderer } from "./Rendering/ChunkRenderDebug.renderer";
import { ChunkRenderFlashes } from "./Rendering/ChunkRenderFlashes";
import { MapRenderer } from "./Rendering/Map.renderer";
import { ReproductibilityMapRenderer } from "./Rendering/ReproductibilityMap.renderer";
import { SeedRangeRenderer } from "./Rendering/SeedRange.renderer";
import { SporesRenderer } from "./Rendering/Spores.renderer";
import { TileInfoRenderer } from "./Rendering/TileInfo.renderer";
import { WaypointRenderer } from "./Rendering/Waypoint.renderer";
import {
  MapOverlayLayerResource,
  MapViewResource,
} from "./Resources/MapView.resource";
import { MapViewportResource } from "@/client/code/Map/Resources/MapViewport.resource";
import { DebugOverlayRenderSystem } from "./Systems/DebugOverlayRender.system";
import { MapRenderSystem } from "./Systems/MapRender.system";
import { SeedRangeRenderSystem } from "./Systems/SeedRangeRender.system";
import { SporesRenderSystem } from "./Systems/SporesRender.system";
import { TileInfoRenderSystem } from "./Systems/TileInfoRender.system";
import { WaypointRenderSystem } from "./Systems/WaypointRender.system";
import type { MapViewConfig } from "@/client/code/Map/Types/Map.type";

/** Renderers PixiJS de la carte ; à enregistrer avant les autres vues. */
export function registerMapView(
  runtime: GameRuntime,
  config: MapViewConfig = {},
): void {
  const world = runtime.world;
  const stage = world.resources.get(StageResource);
  const { display } = world.resources.get(MapViewportResource);

  const grid = new MapRenderer(display);
  // Un clic sur la carte doit avoir une cible, même sans cellule vivante.
  grid.eventMode = "static";
  stage.addChildAt(grid, 0);

  const reproductibility = new ReproductibilityMapRenderer(display);
  const seedRange = new SeedRangeRenderer(display);
  const chunkDebug = new ChunkRenderDebugRenderer(display);
  reproductibility.visible = false;
  chunkDebug.visible = false;
  // Sous les overlays de diagnostic et les aperçus de placement.
  const spores = new SporesRenderer(display);
  // Au-dessus de tout le reste : c'est le repère du joueur.
  const waypoint = new WaypointRenderer(display);
  grid
    .getOverlayLayer()
    .addChild(seedRange, spores, reproductibility, chunkDebug, waypoint);

  const tileInfoLayer = createUiLayer(runtime, "tileInfoLayer");
  const tileInfo = new TileInfoRenderer(config.tileInfoLayout);
  tileInfoLayer.addChild(tileInfo);

  runtime
    .addResource(MapViewResource, {
      grid,
      tileInfoLayer,
      tileInfo,
      spores,
      waypoint,
      reproductibility,
      seedRange,
      chunkDebug,
      chunkFlashes: new ChunkRenderFlashes(),
      renderedTileInfoRevision: -1,
      renderedOverlaysRevision: -1,
      renderedSporesRevision: -1,
      renderedWaypointRevision: -1,
      renderedSeedRangeRevision: -1,
      renderedScreenRevision: -1,
    })
    .addResource(MapOverlayLayerResource, grid.getOverlayLayer())
    .addSystem(new MapRenderSystem())
    .addSystem(new SeedRangeRenderSystem())
    .addSystem(new SporesRenderSystem())
    .addSystem(new WaypointRenderSystem())
    .addSystem(new DebugOverlayRenderSystem())
    .addSystem(new TileInfoRenderSystem())
    .addDisposable(() => {
      grid.destroyGrid();
      stage.removeChild(grid);
      grid.destroy({ children: true });
    });
}

export { MapOverlayLayerResource, MapViewResource };
