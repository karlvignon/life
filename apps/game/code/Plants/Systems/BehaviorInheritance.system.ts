import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { PLANTS_SYSTEMS } from "../SystemNames";
import { simulationStepActive } from "../../Core/Contracts/Simulation.contract";
import { BehaviorCatalogResource } from "../Resources/BehaviorCatalog.resource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipeline.resource";
import { inheritBehaviorSet } from "../Behaviors/Evolution/BehaviorInheritance";

export class BehaviorInheritanceSystem implements System {
  readonly name = PLANTS_SYSTEMS.behaviorInheritance;
  readonly phase = SystemPhase.Simulation;
  readonly runIf = simulationStepActive;
  readonly after = [PLANTS_SYSTEMS.birthCompetition] as const;
  readonly reads = [EvolutionPipelineResource, BehaviorCatalogResource];
  readonly writes = [EvolutionPipelineResource];

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const pipeline = world.resources.get(EvolutionPipelineResource);
    if (!pipeline.snapshot || !pipeline.competition) return;
    const catalog = world.resources.get(BehaviorCatalogResource);
    const cells = new Map(
      pipeline.snapshot.cells.map((cell) => [cell.index, cell]),
    );
    pipeline.inheritedBehaviors = new Map(
      [...pipeline.competition.acceptedBirths].map(([index, birth]) => [
        index,
        inheritBehaviorSet(
          birth.parentContributions,
          cells,
          pipeline.snapshot!.cycle,
          index,
          catalog,
        ),
      ]),
    );
  }
}
