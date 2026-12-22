import {
  createSimulationStep,
  PreSimulationStage,
  SimulationStepResource,
} from "../Contracts/Simulation.contract";
import type { GameRuntime } from "../Runtime/GameRuntime";
import { CORE_SYSTEMS } from "../SystemNames";
import type { System } from "../ECS/System";
import { SystemPhase } from "../ECS/System";

/**
 * Porte de pas : ouvre le pas de simulation pendant une seule frame par
 * cycle. Les frames intermédiaires, où le cycle n'a pas changé, laissent
 * inactifs les systèmes conditionnés par `simulationStepActive`.
 */
export class SimulationStepSystem implements System {
  readonly name = CORE_SYSTEMS.simulationStep;
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = PreSimulationStage.Step;
  readonly writes = [SimulationStepResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const step = world.resources.get(SimulationStepResource);
    step.active = step.cycle > 0 && step.cycle !== step.steppedCycle;
    if (step.active) step.steppedCycle = step.cycle;
  }
}

/**
 * Installe le pas de simulation et sa porte s'ils manquent : Core le fait en
 * jeu, un test qui assemble des features sans Core l'appelle lui-même.
 */
export function installSimulationStep(runtime: GameRuntime): void {
  if (!runtime.world.resources.has(SimulationStepResource)) {
    runtime.addResource(SimulationStepResource, createSimulationStep());
  }
  if (!runtime.scheduler.hasSystem(CORE_SYSTEMS.simulationStep)) {
    runtime.addSystem(new SimulationStepSystem());
  }
}
