import type { CellOffset } from "@/shared/content/map/grid";
import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { World } from "../../Core/ECS/World";
import { screenToGrid } from "../Utilities/Viewport";
import { MapViewportResource } from "./MapViewport.resource";

/**
 * La visée : quelle case est sous un point de l'écran. Le survol, le
 * waypoint, la pose d'une carte et le focus de la caméra passent tous par
 * elle, et ne savent rien de la façon dont la carte est projetée.
 *
 * Par défaut, la carte est à plat (`flatPicking`). Un affichage qui la
 * projette autrement remplace la ressource par sa propre visée.
 */
export interface MapPicking {
  /** Case sous ce point de l'écran ; `null` hors de la carte. */
  cellAt(screenX: number, screenY: number): Readonly<CellOffset> | null;
}

export const MapPickingResource = defineResource<MapPicking>("map.picking");

/** Visée d'une carte à plat, placée à l'écran par `MapViewport`. */
export function flatPicking(world: World): MapPicking {
  return {
    cellAt: (screenX, screenY) =>
      screenToGrid(
        world.resources.get(MapViewportResource),
        world.resources.get(CellGridResource),
        screenX,
        screenY,
      ),
  };
}
