import type { World } from "../Core/ECS/World";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  emptyPickups,
  emptyPickupsExtraction,
  PickupsExtractionResource,
  PickupsResource,
} from "./Resources/Pickups.resource";
import { PickupsExtractionSystem } from "./Systems/PickupsExtraction.system";

/** Les pickups reçus du serveur. La carte de la partie doit être montée. */
export function installLootsState(world: World): void {
  world.resources.add(PickupsResource, emptyPickups());
}

/** Part cliente des loots, sans renderer : ce que lira le rendu. */
export function registerLootsExtraction(runtime: GameRuntime): void {
  runtime
    .addResource(PickupsExtractionResource, emptyPickupsExtraction())
    .addSystem(new PickupsExtractionSystem());
}

export { PickupsExtractionResource, PickupsResource };
export type { Pickups } from "./Resources/Pickups.resource";
export {
  applyPickupChanges,
  restorePickups,
} from "./Storage/PickupReplication";
export type {
  PickupChanges,
  PickupRecord,
  PickupsSnapshot,
} from "./Types/Pickup.type";
