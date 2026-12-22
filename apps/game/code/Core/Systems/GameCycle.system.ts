import {
  PreSimulationStage,
  SimulationControlEvents,
  SimulationStepResource,
} from "../Contracts/Simulation.contract";
import { CORE_SYSTEMS } from "../SystemNames";
import type { System } from "../ECS/System";
import { SystemPhase } from "../ECS/System";
import {
  DeltaTimeResource,
  GameClockResource,
  SimulationSpeedResource,
} from "../Runtime/RuntimeResources";

/**
 * Applique la vitesse demandée, puis fait avancer l'horloge de simulation.
 * Au plus un cycle est produit par frame : chaque cycle reçoit ainsi un pas
 * de simulation complet.
 */
export class GameCycleSystem implements System {
  readonly name = CORE_SYSTEMS.gameClock;
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = PreSimulationStage.Clock;
  readonly reads = [
    DeltaTimeResource,
    SimulationControlEvents.resource,
  ] as const;
  readonly writes = [
    GameClockResource,
    SimulationSpeedResource,
    SimulationStepResource,
  ] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const dtMs = world.resources.get(DeltaTimeResource).milliseconds;
    const speed = world.resources.get(SimulationSpeedResource);
    for (const { stepsPerSecond } of SimulationControlEvents.of(world).read(
      "simulation:set-speed",
    )) {
      // Une vitesse invalide est refusée ; une vitesse hors bornes, ramenée.
      if (!Number.isFinite(stepsPerSecond)) continue;
      speed.stepsPerSecond = Math.min(
        speed.maximum,
        Math.max(speed.minimum, stepsPerSecond),
      );
    }
    const clock = world.resources.get(GameClockResource);
    if (clock.consumeDueSteps(dtMs, speed.stepsPerSecond) === 0) return;
    const step = world.resources.get(SimulationStepResource);
    if (step.cycle >= Number.MAX_SAFE_INTEGER) {
      throw new RangeError("Game cycle exceeded Number.MAX_SAFE_INTEGER");
    }
    step.cycle += 1;
  }
}
