import { SimulationCycleResource } from "../../Core/Contracts/Cell.contract";
import { SeasonStateResource } from "../../Core/Contracts/Season.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { SeasonCalendarResource } from "../Resources/SeasonCalendar.resource";

/** Aligne l'état de saison sur le cycle de simulation courant. */
export class SeasonProgressSystem implements System {
  readonly name = "season.progress";
  readonly phase = SystemPhase.PreSimulation;
  /** Après l'horloge (-100), avant la météo (-80). */
  readonly priority = -90;
  readonly reads = [SimulationCycleResource, SeasonCalendarResource] as const;
  readonly writes = [SeasonStateResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const cycle = world.resources.get(SimulationCycleResource).current;
    const state = world.resources.get(SeasonStateResource);
    if (state.transition.currentCycle === cycle) return;
    state.transition = world.resources
      .get(SeasonCalendarResource)
      .transitionAt(cycle);
  }
}
