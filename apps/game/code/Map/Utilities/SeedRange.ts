import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import { createCellAttributeReader } from "../../Attributes/main";
import type { World } from "../../Core/ECS/World";
import type { TeamId } from "@/server/src/content/teams";
import { GridPositionComponentType } from "../../Core/Contracts/Cell.contract";
import { LivingCellTag } from "../../Core/Contracts/Cell.contract";
import { OwnershipComponentType } from "../../Core/Contracts/Cell.contract";
import { packIndex, type CellIndex } from "../Types/Grid.type";

/**
 * Cases dans lesquelles une équipe peut semer : carré de rayon `seedRange`
 * autour de chacune de ses cellules qui en porte un.
 *
 * Seule la valeur courante de l'attribut compte : une cellule de portée nulle
 * ne sème pas, quels que soient les modificateurs qui y mènent. Tant qu'elle
 * pousse, ses modificateurs innés sont sans effet : elle n'ouvre aucune
 * portée.
 */
export function collectSeedRangeCoverage(
  world: World,
  teamId: TeamId,
): Set<CellIndex> {
  const grid = world.resources.get(CellGridResource);
  const covered = new Set<CellIndex>();
  const attributes = createCellAttributeReader(world);

  for (const [entity, , position, ownership] of world.query(
    LivingCellTag,
    GridPositionComponentType,
    OwnershipComponentType,
  )) {
    if (ownership.teamId !== teamId) continue;
    const range = Math.floor(attributes.current(entity, "seedRange"));
    if (range < 1) continue;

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
