import { SimulationCycleResource } from "../Contracts/Cell.contract";
import type { System } from "../ECS/System";
import { SystemPhase } from "../ECS/System";
import {
  DeltaTimeResource,
  GameClockResource,
  SimulationSpeedResource,
} from "../Runtime/RuntimeResources";

/**
 * Fait avancer l'horloge de simulation. Au plus un cycle est produit par
 * frame : chaque cycle reçoit ainsi un pas de simulation complet.
 */
export class GameCycleSystem implements System {
  readonly name = "core.game-clock";
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = -100;
  readonly reads = [DeltaTimeResource, SimulationSpeedResource] as const;
  readonly writes = [GameClockResource, SimulationCycleResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const dtMs = world.resources.get(DeltaTimeResource).milliseconds;
    const speed = world.resources.get(SimulationSpeedResource).stepsPerSecond;
    const clock = world.resources.get(GameClockResource);
    const [cycle] = clock.consumeDueCycles(dtMs, speed, 1);
    if (cycle !== undefined) {
      world.resources.get(SimulationCycleResource).current = cycle;
    }
  }
}
