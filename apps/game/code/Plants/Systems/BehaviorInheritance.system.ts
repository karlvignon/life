import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipeline.resource";
import { inheritBehaviorSet } from "../Utilities/EvolutionAlgorithms";

export class BehaviorInheritanceSystem implements System {
  readonly name = "plants.behavior-inheritance";
  readonly phase = SystemPhase.Simulation;
  readonly after = ["plants.birth-competition"];
  readonly reads = [EvolutionPipelineResource];
  readonly writes = [EvolutionPipelineResource];

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const pipeline = world.resources.get(EvolutionPipelineResource);
    if (!pipeline.stepActive || !pipeline.snapshot || !pipeline.competition)
      return;
    const cells = new Map(
      pipeline.snapshot.cells.map((cell) => [cell.index, cell]),
    );
    pipeline.inheritedBehaviors = new Map(
      [...pipeline.acceptedBirths].map(([index, birth]) => [
        index,
        inheritBehaviorSet(
          birth.parentContributions,
          cells,
          pipeline.snapshot!.cycle,
          index,
        ),
      ]),
    );
  }
}
