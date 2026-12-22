import {
  PreSimulationStage,
  simulationStepActive,
  SimulationStepResource,
} from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { expireModifiers } from "../Utilities/ModifierRemovals";
import { ModifierStoreResource } from "../Resources/ModifierStore.resource";

/**
 * Retire, au début du cycle, les modificateurs de case et de cellule échus.
 * Une durée se compte en cycles : rien ne peut échoir entre deux pas.
 */
export class ModifierExpirationSystem implements System {
  readonly name = "attributes.modifier-expiration";
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = PreSimulationStage.Upkeep;
  readonly reads = [SimulationStepResource] as const;
  readonly writes = [ModifierStoreResource] as const;
  readonly runIf = simulationStepActive;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    expireModifiers(world, world.resources.get(SimulationStepResource).cycle);
  }
}
