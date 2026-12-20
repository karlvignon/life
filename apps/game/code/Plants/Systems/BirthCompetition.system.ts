import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipeline.resource";
import { resolveBirthCompetition } from "../Utilities/EvolutionAlgorithms";

export class BirthCompetitionSystem implements System {
  readonly name = "plants.birth-competition";
  readonly phase = SystemPhase.Simulation;
  readonly after = ["plants.evolution"];
  readonly reads = [EssenceCatalogResource, EvolutionPipelineResource];
  readonly writes = [EvolutionPipelineResource];

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const pipeline = world.resources.get(EvolutionPipelineResource);
    if (!pipeline.stepActive || !pipeline.snapshot) return;
    pipeline.competition = resolveBirthCompetition(
      pipeline.generations,
      pipeline.snapshot.cells,
      pipeline.snapshot.cycle,
      world.resources.get(EssenceCatalogResource),
    );
    pipeline.acceptedBirths = pipeline.competition.acceptedBirths;
  }
}
