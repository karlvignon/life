import { defineResource } from "../../Core/ECS/ComponentType";
import type { BehaviorInstance } from "../Components/BehaviorSet.component";
import type {
  BirthCompetitionResult,
  EssenceGeneration,
  EvolutionSnapshot,
} from "../Behaviors/Evolution/EvolutionTypes";

/**
 * Données transitoires d'un pas de simulation, passées d'un système Plants au
 * suivant. Quel cycle, et si le pas tourne : c'est `SimulationStepResource`.
 */
export class EvolutionPipeline {
  snapshot: EvolutionSnapshot | null = null;
  generations: ReadonlyArray<EssenceGeneration> = Object.freeze([]);
  competition: BirthCompetitionResult | null = null;
  inheritedBehaviors: ReadonlyMap<
    number,
    ReadonlyArray<Readonly<BehaviorInstance>>
  > = new Map();

  reset(snapshot: EvolutionSnapshot): void {
    this.snapshot = snapshot;
    this.generations = Object.freeze([]);
    this.competition = null;
    this.inheritedBehaviors = new Map();
  }
}

export const EvolutionPipelineResource = defineResource<EvolutionPipeline>(
  "plants.evolution-pipeline",
);
