import { DevSettingsResource } from "@/client/code/Core/Contracts/DevSettings.contract";
import type { System } from "@/client/code/Core/ECS/System";
import type { World } from "@/client/code/Core/ECS/World";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import {
  DeltaTimeResource,
  SimulationSpeedResource,
} from "@/client/code/Core/Runtime/RuntimeResources";
import { HoveredGridCellResource } from "@/client/code/Map/Resources/HoveredGridCell.resource";
import { MapExtractionResource } from "@/client/code/Map/Resources/MapExtraction.resource";
import { MapViewResource } from "../Resources/MapView.resource";

/**
 * Applique la mise à jour visuelle extraite aux plantes et aux fixtures, et
 * teinte la dalle survolée ; ne lit aucune cellule. Les réglages de
 * diagnostic y changent la couleur des plantes et font noter les cases
 * réécrites, que `map.debug-overlay-render` fait clignoter.
 *
 * À chaque frame, les plantes poussent de la part de cycle écoulée : au
 * rythme de la partie, et plus du tout quand elle est en pause.
 */
export class MapRenderSystem implements System {
  readonly name = "map.render";
  readonly phase = SystemPhase.Render;
  readonly reads = [
    HoveredGridCellResource,
    DevSettingsResource,
    DeltaTimeResource,
    SimulationSpeedResource,
  ] as const;
  readonly writes = [MapExtractionResource, MapViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(MapViewResource);
    view.ground.setHovered(
      world.resources.get(HoveredGridCellResource).position,
    );
    this.applyUpdate(world);
    const { milliseconds } = world.resources.get(DeltaTimeResource);
    const { stepsPerSecond } = world.resources.get(SimulationSpeedResource);
    view.cells.advance((milliseconds / 1000) * stepsPerSecond);
  }

  private applyUpdate(world: World): void {
    const view = world.resources.get(MapViewResource);
    const extraction = world.resources.get(MapExtractionResource);
    const update = extraction.pendingUpdate;
    if (!update) return;
    extraction.pendingUpdate = null;
    // L'extraction renvoie toute la carte quand ce réglage change : les
    // plantes déjà posées reprennent donc leur couleur avec les autres.
    const settings = world.resources.get(DevSettingsResource);
    view.cells.teamColors = settings.teamColorsEnabled;
    const rewritten = view.cells.applyUpdate(update);
    if (settings.chunkRenderDebugEnabled) view.tileFlashes.flash(rewritten);
  }
}
