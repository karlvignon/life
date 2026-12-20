import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { MapCycleResource } from "../Resources/MapCycle.resource";
import { ModifierIndexResource } from "../Resources/ModifierIndex.resource";

export class ModifierExpirationSystem implements System {
  readonly name = "map.modifier-expiration";
  readonly phase = SystemPhase.PreSimulation;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const cycle = world.resources.get(MapCycleResource).current;
    world.resources.get(ModifierIndexResource).expireBeforeCycle(cycle);
  }
}
