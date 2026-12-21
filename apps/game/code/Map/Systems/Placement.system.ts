import {
  PlayerIndexResource,
  StaminaComponentType,
  type StaminaComponent,
} from "../../Core/Contracts/Player.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import {
  BehaviorSetComponentType,
  createBehaviorSet,
  createBehaviorSetFromIds,
} from "../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { OwnershipComponentType } from "../Components/Ownership.component";
import { RotationComponentType } from "../Components/Rotation.component";
import { GridResource } from "../Resources/Grid.resource";
import { MapChangeBufferResource } from "../Resources/MapChangeBuffer.resource";
import {
  MapCommandQueueResource,
  resolvePlacementCell,
  type MapCommand,
} from "../Resources/MapCommandQueue.resource";
import { MapRevisionResource } from "../Resources/MapRevision.resource";
import { SpatialIndexResource } from "../Resources/SpatialIndex.resource";
import {
  queueSpawnLivingCell,
  validateLivingCellData,
} from "../Storage/LivingCellStorage";
import {
  validatePlacement,
  validateSeeding,
} from "../Utilities/PlacementRules";

type PlaceCellsCommand = Extract<MapCommand, { kind: "place-cells" }>;

/**
 * Pose un motif de cellules de façon atomique : géométrie, règles de semis
 * et stamina sont vérifiées avant toute mutation.
 */
export class PlacementSystem implements System {
  readonly name = "map.placement";
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = 30;
  readonly reads = [MapCommandQueueResource, GridResource] as const;
  readonly writes = [
    SpatialIndexResource,
    MapChangeBufferResource,
    MapRevisionResource,
    StaminaComponentType,
  ] as const;

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const queue = world.resources.get(MapCommandQueueResource);
    const grid = world.resources.get(GridResource);
    const spatial = world.resources.get(SpatialIndexResource);
    for (const request of queue.take("place-cells")) {
      if (request.command.kind !== "place-cells") continue;
      const { cells, template } = request.command;
      const result =
        request.command.rules === "seeding"
          ? validateSeeding(world, cells, template)
          : validatePlacement(world, cells, template.essenceId);
      if (!result.accepted) {
        queue.resolve(request.id, result);
        continue;
      }
      const payment = resolvePayment(world, request.command);
      if (payment === "rejected") {
        queue.resolve(request.id, {
          accepted: false,
          reason: "insufficient-stamina",
        });
        continue;
      }

      try {
        const placements = cells.map((cell) =>
          resolvePlacementCell(template, cell),
        );
        for (const placement of placements) validateLivingCellData(placement);
        for (const placement of placements) {
          const position = { x: placement.x, y: placement.y };
          const occupant = spatial.getAt(position.x, position.y, grid.width);
          if (occupant === undefined) {
            queueSpawnLivingCell(world, commands, placement);
            continue;
          }
          const essence = world.requireComponent(
            occupant,
            EssenceRefComponentType,
          );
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
            .addComponent(
              occupant,
              BehaviorSetComponentType,
              placement.behaviors
                ? createBehaviorSet(placement.behaviors)
                : createBehaviorSetFromIds(placement.behaviorIds ?? []),
            )
            .defer(() => {
              world.resources.get(MapChangeBufferResource).push({
                ...position,
                alive: true,
                essenceId: essence.essenceId,
              });
              world.resources.get(MapRevisionResource).increment();
            });
        }
        if (payment) payment.stamina.current -= payment.cost;
        queue.resolve(request.id, { accepted: true });
      } catch (error) {
        queue.resolve(request.id, {
          accepted: false,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
}

/** Retrouve la stamina à débiter, ou "rejected" si le joueur ne peut pas payer. */
function resolvePayment(
  world: World,
  command: PlaceCellsCommand,
): { stamina: StaminaComponent; cost: number } | "rejected" | null {
  const cost = command.staminaCost ?? 0;
  if (cost === 0) return null;
  if (!Number.isFinite(cost) || cost < 0) return "rejected";
  const player = world.resources
    .tryGet(PlayerIndexResource)
    ?.get(command.template.playerId);
  const stamina =
    player === undefined
      ? undefined
      : world.getComponent(player, StaminaComponentType);
  return stamina && stamina.current >= cost ? { stamina, cost } : "rejected";
}
