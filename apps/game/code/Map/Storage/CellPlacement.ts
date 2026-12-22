import {
  CellChangeLogResource,
  CellGridResource,
  CellRevisionResource,
  CellSpatialResource,
  OwnershipComponentType,
  RotationComponentType,
} from "../../Core/Contracts/Cell.contract";
import type { CommandBuffer } from "../../Core/ECS/CommandBuffer";
import type { World } from "../../Core/ECS/World";
import { EssenceRefComponentType, plantCellBehaviors } from "../../Plants/main";
import type {
  PlacementRequest,
  PlacementResult,
} from "../Types/Placement.type";
import { resolvePlacementCell } from "../Utilities/PlacementCells";
import {
  validatePlacement,
  validateSeeding,
} from "../Utilities/PlacementRules";
import {
  queueSpawnLivingCell,
  validateLivingCellData,
} from "./LivingCellStorage";

/**
 * Pose un motif de cellules, en entier ou pas du tout, et répond tout de
 * suite. Map revalide la demande (géométrie, règles de semis, données de
 * chaque cellule) : rien de ce qu'affirme l'appelant n'est cru.
 *
 * Une case vide reçoit une cellule ; une case déjà vivante de la même essence
 * change de propriétaire, d'orientation et de comportements.
 *
 * Les changements passent par `commands` : ils valent à la fin de la phase et
 * s'annulent avec elle si un système suivant échoue.
 */
export function placeCells(
  world: World,
  commands: CommandBuffer,
  { cells, template, rules = "free" }: PlacementRequest,
): PlacementResult {
  const validation =
    rules === "seeding"
      ? validateSeeding(world, cells, template)
      : validatePlacement(world, cells, template.essenceId);
  if (!validation.accepted) return validation;

  const grid = world.resources.get(CellGridResource);
  const spatial = world.resources.get(CellSpatialResource);
  try {
    // Toute donnée invalide est refusée avant la première commande.
    const placements = cells.map((cell) => {
      const placement = resolvePlacementCell(template, cell);
      validateLivingCellData(placement);
      return { placement, behaviors: plantCellBehaviors(placement) };
    });
    for (const { placement, behaviors } of placements) {
      const position = { x: placement.x, y: placement.y };
      const occupant = spatial.getAt(position.x, position.y, grid.width);
      if (occupant === undefined) {
        queueSpawnLivingCell(world, commands, placement);
        continue;
      }
      const essence = world.requireComponent(occupant, EssenceRefComponentType);
      commands
        .addComponent(
          occupant,
          OwnershipComponentType,
          Object.freeze({
            playerId: template.playerId,
            teamId: template.teamId,
          }),
        )
        .addComponent(
          occupant,
          RotationComponentType,
          Object.freeze({ degrees: template.rotationDegrees ?? 0 }),
        )
        .addComponent(occupant, behaviors.type, behaviors.value)
        .defer(() => {
          world.resources.get(CellChangeLogResource).push({
            ...position,
            alive: true,
            essenceId: essence.essenceId,
          });
          world.resources.get(CellRevisionResource).increment();
        });
    }
    return { accepted: true };
  } catch (error) {
    return {
      accepted: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}
