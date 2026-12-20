import { SEED_RANGE_BEHAVIOR_ID } from "../../Core/Contracts/Cell.contract";
import type { World } from "../../Core/ECS/World";
import type { TeamId } from "@/shared/contracts/Team";
import { BehaviorSetComponentType } from "../Components/BehaviorSet.component";
import { GridPositionComponentType } from "../Components/GridPosition.component";
import { LivingCellComponentType } from "../Components/LivingCell.component";
import { OwnershipComponentType } from "../Components/Ownership.component";
import { GridResource } from "../Resources/Grid.resource";
import { packIndex, type CellIndex } from "../Types/Grid.type";

/**
 * Cases dans lesquelles une équipe peut semer : carré de rayon `value`
 * autour de chacune de ses cellules portant une portée de semis.
 */
export function collectSeedRangeCoverage(
  world: World,
  teamId: TeamId,
): Set<CellIndex> {
  const grid = world.resources.get(GridResource);
  const covered = new Set<CellIndex>();

  for (const [, , position, ownership, behaviorSet] of world.query(
    LivingCellComponentType,
    GridPositionComponentType,
    OwnershipComponentType,
    BehaviorSetComponentType,
  )) {
    if (ownership.teamId !== teamId) continue;
    const range = seedRangeOf(behaviorSet.behaviors);
    if (range === null) continue;

    const minX = Math.max(0, position.x - range);
    const maxX = Math.min(grid.width - 1, position.x + range);
    const minY = Math.max(0, position.y - range);
    const maxY = Math.min(grid.height - 1, position.y + range);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        covered.add(packIndex(x, y, grid.width));
      }
    }
  }
  return covered;
}

function seedRangeOf(
  behaviors: ReadonlyArray<{
    readonly behaviorId: string;
    readonly state?: Readonly<Record<string, unknown>>;
  }>,
): number | null {
  for (const behavior of behaviors) {
    if (behavior.behaviorId !== SEED_RANGE_BEHAVIOR_ID) continue;
    const value = behavior.state?.value;
    return typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0
      ? value
      : null;
  }
  return null;
}
