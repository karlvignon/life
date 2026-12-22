import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { PLANTS_SYSTEMS } from "../SystemNames";
import { simulationStepActive } from "../../Core/Contracts/Simulation.contract";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipeline.resource";
import { resolveBirthCompetition } from "../Behaviors/Evolution/BirthCompetition";

export class BirthCompetitionSystem implements System {
  readonly name = PLANTS_SYSTEMS.birthCompetition;
  readonly phase = SystemPhase.Simulation;
  readonly runIf = simulationStepActive;
  readonly after = [PLANTS_SYSTEMS.growth] as const;
  readonly reads = [EssenceCatalogResource, EvolutionPipelineResource];
  readonly writes = [EvolutionPipelineResource];

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const pipeline = world.resources.get(EvolutionPipelineResource);
    if (!pipeline.snapshot) return;
    pipeline.competition = resolveBirthCompetition(
      pipeline.generations,
      pipeline.snapshot.cells,
      pipeline.snapshot.cycle,
      world.resources.get(EssenceCatalogResource),
    );
  }
}
