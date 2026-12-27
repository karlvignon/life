import {
  PreSimulationStage,
  SimulationStepResource,
} from "../../Core/Contracts/Simulation.contract";
import { SeasonStateResource } from "../../Core/Contracts/Season.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { SEASON_SYSTEMS } from "../SystemNames";
import { SeasonCalendarResource } from "../Resources/SeasonCalendar.resource";

/** Aligne l'état de saison sur le cycle de simulation courant. */
export class SeasonProgressSystem implements System {
  readonly name = SEASON_SYSTEMS.progress;
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = PreSimulationStage.Environment;
  readonly reads = [SimulationStepResource, SeasonCalendarResource] as const;
  readonly writes = [SeasonStateResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const cycle = world.resources.get(SimulationStepResource).cycle;
    const state = world.resources.get(SeasonStateResource);
    if (state.transition.currentCycle === cycle) return;
    state.transition = world.resources
      .get(SeasonCalendarResource)
      .transitionAt(cycle);
  }
}
