import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { MapCameraResource } from "@/client/code/Map/Resources/MapCamera.resource";
import { MapOrbitResource } from "@/client/code/Map/Resources/MapOrbit.resource";
import { MapViewportResource } from "@/client/code/Map/Resources/MapViewport.resource";
import { orbitPose } from "@/client/code/Map/Utilities/OrbitCamera";
import { ScreenSizeResource } from "@/client/code/Core/Runtime/ClientResources";
import { StageResource } from "../../Core/view";
import { MapViewResource } from "../Resources/MapView.resource";

/**
 * Part du sol éclairée avec ses ombres autour du point visé, en part de la
 * distance de la caméra : ce qu'elle voit, et un peu plus.
 */
const SHADOW_REACH = 0.9;

/**
 * Place la caméra de la scène là où l'orbite la met, centre l'éclairage sur
 * ce qu'elle regarde, et donne à la visée la taille de l'écran. Ne décide de rien : la caméra est un état du
 * client (`MapCamera`, `MapOrbit`), que ses entrées font bouger.
 */
export class MapCameraRenderSystem implements System {
  readonly name = "map.camera-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [
    MapCameraResource,
    MapOrbitResource,
    MapViewportResource,
    ScreenSizeResource,
  ] as const;
  readonly writes = [StageResource, MapViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const stage = world.resources.get(StageResource);
    const { target, position, distance } = orbitPose(
      world.resources.get(MapCameraResource),
      world.resources.get(MapOrbitResource),
      world.resources.get(MapViewportResource).display,
    );
    stage.camera.position.set(position.x, position.y, position.z);
    stage.camera.lookAt(target.x, 0, target.z);
    // La visée lit la caméra avant le prochain dessin : elle doit être à jour.
    stage.camera.updateMatrixWorld();
    stage.lightAround(target.x, target.z, distance * SHADOW_REACH, distance);

    // La visée de la prochaine frame part de ce que cette frame affiche.
    const { width, height } = world.resources.get(ScreenSizeResource);
    const { screen } = world.resources.get(MapViewResource);
    screen.width = width;
    screen.height = height;
  }
}
