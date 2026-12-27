import { CellGridResource } from "@/client/code/Core/Contracts/Cell.contract";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { MapPickingResource } from "@/client/code/Map/Resources/MapPicking.resource";
import { MapViewportResource } from "@/client/code/Map/Resources/MapViewport.resource";
import type { TileInfoView } from "@/client/code/Map/Types/TileInfo.type";
import { ViewStore } from "../Core/Utilities/ViewStore";
import { StageResource } from "../Core/view";
import {
  loadBehaviorIconAtlas,
  type BehaviorIconMarkup,
} from "./Rendering/BehaviorIconAtlas";
import { CellsRenderer } from "./Rendering/Cells.renderer";
import { GroundRenderer } from "./Rendering/Ground.renderer";
import { MapPicker } from "./Rendering/MapPicker";
import { ScoreLabels } from "./Rendering/ScoreLabels";
import { SporesRenderer } from "./Rendering/Spores.renderer";
import { TileFlashes } from "./Rendering/TileFlashes";
import { WaypointRenderer } from "./Rendering/Waypoint.renderer";
import { MapViewResource } from "./Resources/MapView.resource";
import { DebugOverlayRenderSystem } from "./Systems/DebugOverlayRender.system";
import { MapCameraRenderSystem } from "./Systems/MapCameraRender.system";
import { MapRenderSystem } from "./Systems/MapRender.system";
import { SeedRangeRenderSystem } from "./Systems/SeedRangeRender.system";
import { SporesRenderSystem } from "./Systems/SporesRender.system";
import { TileInfoRenderSystem } from "./Systems/TileInfoRender.system";
import { WaypointRenderSystem } from "./Systems/WaypointRender.system";
import type { MapUi } from "./Types/MapUi.type";

/**
 * La carte en volume : sol, plantes, fixtures, spores, waypoint, caméra, les
 * overlays de diagnostic, et les infos de la case survolée, que
 * `TileInfoPanel` dessine.
 * Requiert une carte regardée en orbite (`map.camera: "orbit"`). Elle
 * remplace la visée à plat par un lancer de rayon dans la scène.
 *
 * `behaviorIcons` : le dessin des icônes des comportements. Sans lui, les
 * pastilles des plantes n'ont que leur couleur.
 */
export function registerMapView(
  runtime: GameRuntime,
  behaviorIcons?: BehaviorIconMarkup,
): MapUi {
  const world = runtime.world;
  const stage = world.resources.get(StageResource);
  const grid = world.resources.get(CellGridResource);
  const { display } = world.resources.get(MapViewportResource);

  const ground = new GroundRenderer(display, grid);
  const cells = new CellsRenderer(display, grid);
  if (behaviorIcons) {
    // Le jeu n'attend pas les icônes : elles se posent dès qu'elles sont là.
    loadBehaviorIconAtlas(behaviorIcons).then(
      (atlas) => cells.badges.setAtlas(atlas),
      (error: unknown) => console.error("Behavior icons not drawn", error),
    );
  }
  const spores = new SporesRenderer(display, grid.width * grid.height);
  const waypoint = new WaypointRenderer(display);
  const scores = new ScoreLabels(display);
  const objects = [
    ground.object,
    cells.object,
    spores.object,
    waypoint.object,
    scores.object,
  ];
  stage.scene.add(...objects);

  // La visée sert des systèmes d'entrée qui ne déclarent pas la taille de
  // l'écran : elle lit celle que `map.camera-render` a vue en dernier.
  const screen = { width: 0, height: 0 };
  world.resources.set(
    MapPickingResource,
    new MapPicker(stage.camera, display, grid, cells, () => screen),
  );

  const ui: MapUi = {
    tileInfo: new ViewStore<Readonly<TileInfoView> | null>(null),
  };
  runtime
    .addResource(MapViewResource, {
      ui,
      ground,
      cells,
      spores,
      waypoint,
      scores,
      tileFlashes: new TileFlashes(),
      screen,
      renderedSporesRevision: -1,
      renderedWaypointRevision: -1,
      renderedSeedRangeRevision: -1,
      renderedOverlaysRevision: -1,
    })
    .addSystem(new MapCameraRenderSystem())
    .addSystem(new MapRenderSystem())
    .addSystem(new SeedRangeRenderSystem())
    .addSystem(new SporesRenderSystem())
    .addSystem(new WaypointRenderSystem())
    .addSystem(new TileInfoRenderSystem())
    .addSystem(new DebugOverlayRenderSystem())
    .addDisposable(() => {
      stage.scene.remove(...objects);
      ground.destroy();
      cells.destroy();
      spores.destroy();
      waypoint.destroy();
      scores.destroy();
    });
  return ui;
}

export { MapViewResource };

export {
  BEHAVIOR_ICON_PIXELS,
  type BehaviorIconMarkup,
} from "./Rendering/BehaviorIconAtlas";
export { plantSide } from "./Rendering/CellShape";
export { TileInfoPanel } from "./components/tile-info-panel";
export type { MapUi } from "./Types/MapUi.type";
