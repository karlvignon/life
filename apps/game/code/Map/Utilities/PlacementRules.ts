import type { PlacementCell, PlacementTemplate } from "../Types/Placement.type";
import {
  CellGridResource,
  CellSpatialResource,
} from "../../Core/Contracts/Cell.contract";
import { BLIND_SEEDING_BEHAVIOR_ID } from "@/shared/contracts/Behavior";
import { EssenceRefComponentType } from "../../Plants/main";
import type { World } from "../../Core/ECS/World";
import { packIndex } from "../Types/Grid.type";
import { collectSeedRangeCoverage } from "./SeedRange";

export type PlacementRejection =
  | "empty-placement"
  | "duplicate-position"
  | "out-of-bounds"
  | "essence-conflict"
  | "occupied-pending"
  | "missing-player"
  | "out-of-seed-range";

export type PlacementValidationResult =
  | { readonly accepted: true }
  | { readonly accepted: false; readonly reason: PlacementRejection };

type Cells = ReadonlyArray<PlacementCell>;

/**
 * Règle géométrique commune : chaque case est dans la grille, visée une seule
 * fois, et vide ou déjà occupée par l'essence qu'on y pose (`essenceId`, sauf
 * pour une case qui porte la sienne). Une case prise par une pose de la même
 * frame est refusée.
 */
export function validatePlacement(
  world: World,
  cells: Cells,
  essenceId: string,
): PlacementValidationResult {
  if (cells.length === 0) return reject("empty-placement");
  const grid = world.resources.get(CellGridResource);
  const spatial = world.resources.get(CellSpatialResource);
  const visited = new Set<number>();

  for (const cell of cells) {
    const { x, y } = cell;
    if (!grid.contains(x, y)) return reject("out-of-bounds");
    const index = packIndex(x, y, grid.width);
    if (visited.has(index)) return reject("duplicate-position");
    visited.add(index);
    const occupant = spatial.getByIndex(index);
    if (occupant === undefined) continue;
    // Une case réservée par une pose de la même frame : sa cellule n'existe
    // pas encore, on ne peut ni la lire ni la recouvrir.
    const occupying = world.getComponent(occupant, EssenceRefComponentType);
    if (!occupying) return reject("occupied-pending");
    if (occupying.essenceId !== (cell.essenceId ?? essenceId)) {
      return reject("essence-conflict");
    }
  }
  return { accepted: true };
}

/**
 * Règle de semis d'un joueur : en plus de la règle géométrique, le motif doit
 * porter un semis à l'aveugle ou tenir dans la portée de semis de l'équipe.
 */
export function validateSeeding(
  world: World,
  cells: Cells,
  template: PlacementTemplate,
): PlacementValidationResult {
  if (!template.playerId.trim()) return reject("missing-player");
  const placement = validatePlacement(world, cells, template.essenceId);
  if (!placement.accepted) return placement;
  if (hasBlindSeeding(template)) return placement;

  const grid = world.resources.get(CellGridResource);
  const coverage = collectSeedRangeCoverage(world, template.teamId);
  return cells.every(({ x, y }) => coverage.has(packIndex(x, y, grid.width)))
    ? placement
    : reject("out-of-seed-range");
}

function hasBlindSeeding(template: PlacementTemplate): boolean {
  return (
    (template.behaviors?.some(
      ({ behaviorId }) => behaviorId === BLIND_SEEDING_BEHAVIOR_ID,
    ) ??
      false) ||
    (template.behaviorIds?.includes(BLIND_SEEDING_BEHAVIOR_ID) ?? false)
  );
}

function reject(reason: PlacementRejection): PlacementValidationResult {
  return { accepted: false, reason };
}
