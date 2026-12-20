import type { EssenceId } from "../../../../shared/contracts/Essence";
import type { World } from "../../Core/ECS/World";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { GridResource } from "../Resources/Grid.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";

export interface PlacementValidationResult {
  readonly accepted: boolean;
  readonly reason?:
    | "empty-placement"
    | "duplicate-position"
    | "out-of-bounds"
    | "essence-conflict";
}

/** Règle de placement pure vis-à-vis de Cards : coordonnées + identifiant d'essence. */
export class PlacementValidationSystem {
  validate(
    world: World,
    cells: ReadonlyArray<{ readonly x: number; readonly y: number }>,
    essenceId: EssenceId,
  ): PlacementValidationResult {
    if (cells.length === 0)
      return { accepted: false, reason: "empty-placement" };
    const grid = world.resources.get(GridResource);
    const spatial = world.resources.get(SpatialIndexResource);
    const visited = new Set<string>();

    for (const { x, y } of cells) {
      const key = `${x},${y}`;
      if (visited.has(key))
        return { accepted: false, reason: "duplicate-position" };
      visited.add(key);
      if (!grid.contains(x, y))
        return { accepted: false, reason: "out-of-bounds" };
      const occupant = spatial.getAt(x, y, grid.width);
      if (
        occupant !== undefined &&
        world.requireComponent(occupant, EssenceRefComponentType).essenceId !==
          essenceId
      ) {
        return { accepted: false, reason: "essence-conflict" };
      }
    }
    return { accepted: true };
  }
}
