import type { System } from "../ECS/System";
import { SystemPhase } from "../ECS/System";
import {
  DeltaTimeResource,
  DomainEventsResource,
  GameClockResource,
  SimulationSpeedResource,
} from "../Runtime/RuntimeResources";

/** Lit le temps/vitesse, écrit l'horloge du monde et publie les cycles dus. */
export class GameCycleSystem implements System {
  readonly name = "core.game-clock";
  readonly phase = SystemPhase.Simulation;
  readonly reads = [DeltaTimeResource, SimulationSpeedResource] as const;
  readonly writes = [GameClockResource, DomainEventsResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const dtMs = world.resources.get(DeltaTimeResource).milliseconds;
    const speed = world.resources.get(SimulationSpeedResource).stepsPerSecond;
    const clock = world.resources.get(GameClockResource);
    const events = world.resources.get(DomainEventsResource);

    for (const cycle of clock.consumeDueCycles(dtMs, speed)) {
      events.emit("simulation:cycle-advanced", { cycle });
    }
  }
}
