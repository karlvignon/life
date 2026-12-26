import { createUiLayer, StageResource } from "../Core/view";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { ChunkRenderDebugRenderer } from "./Rendering/ChunkRenderDebug.renderer";
import { ChunkRenderFlashes } from "./Rendering/ChunkRenderFlashes";
import { MapRenderer } from "./Rendering/Map.renderer";
import { ReproductibilityMapRenderer } from "./Rendering/ReproductibilityMap.renderer";
import { SeedRangeRenderer } from "./Rendering/SeedRange.renderer";
import { SporesRenderer } from "./Rendering/Spores.renderer";
import { TileInfoRenderer } from "./Rendering/TileInfo.renderer";
import {
  MapOverlayLayerResource,
  MapViewResource,
} from "./Resources/MapView.resource";
import { MapViewportResource } from "./Resources/MapViewport.resource";
import { DebugOverlayRenderSystem } from "./Systems/DebugOverlayRender.system";
import { MapRenderSystem } from "./Systems/MapRender.system";
import { SeedRangeRenderSystem } from "./Systems/SeedRangeRender.system";
import { SporesRenderSystem } from "./Systems/SporesRender.system";
import { TileInfoRenderSystem } from "./Systems/TileInfoRender.system";
import type { MapViewConfig } from "./Types/Map.type";

/** Renderers PixiJS de la carte ; à enregistrer avant les autres vues. */
export function registerMapView(
  runtime: GameRuntime,
  config: MapViewConfig = {},
): void {
  const world = runtime.world;
  const stage = world.resources.get(StageResource);
  const { cellSize } = world.resources.get(MapViewportResource);

  const grid = new MapRenderer(cellSize);
  // Un clic sur la carte doit avoir une cible, même sans cellule vivante.
  grid.eventMode = "static";
  stage.addChildAt(grid, 0);

  const reproductibility = new ReproductibilityMapRenderer(cellSize);
  const seedRange = new SeedRangeRenderer(cellSize);
  const chunkDebug = new ChunkRenderDebugRenderer(cellSize);
  reproductibility.visible = false;
  chunkDebug.visible = false;
  // Sous les overlays de diagnostic et les aperçus de placement.
  const spores = new SporesRenderer(cellSize);
  grid
    .getOverlayLayer()
    .addChild(seedRange, spores, reproductibility, chunkDebug);

  const tileInfoLayer = createUiLayer(runtime, "tileInfoLayer");
  const tileInfo = new TileInfoRenderer(config.tileInfoLayout);
  tileInfoLayer.addChild(tileInfo);

  runtime
    .addResource(MapViewResource, {
      grid,
      tileInfoLayer,
      tileInfo,
      spores,
      reproductibility,
      seedRange,
      chunkDebug,
      chunkFlashes: new ChunkRenderFlashes(),
      renderedTileInfoRevision: -1,
      renderedOverlaysRevision: -1,
      renderedSporesRevision: -1,
      renderedSeedRangeRevision: -1,
      renderedScreenRevision: -1,
    })
    .addResource(MapOverlayLayerResource, grid.getOverlayLayer())
    .addSystem(new MapRenderSystem())
    .addSystem(new SeedRangeRenderSystem())
    .addSystem(new SporesRenderSystem())
    .addSystem(new DebugOverlayRenderSystem())
    .addSystem(new TileInfoRenderSystem())
    .addDisposable(() => {
      grid.destroyGrid();
      stage.removeChild(grid);
      grid.destroy({ children: true });
    });
}

export { MapOverlayLayerResource, MapViewResource };
