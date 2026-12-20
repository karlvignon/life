import { defineResource } from "../../Core/ECS/ComponentType";
import type { BehaviorInstance } from "../Components/BehaviorSetComponent";
import type {
  AcceptedBirth,
  BirthCompetitionResult,
  EssenceGeneration,
  EvolutionSnapshot,
} from "../Systems/EvolutionAlgorithms";

export class EvolutionPipeline {
  cycle = -1;
  snapshot: EvolutionSnapshot | null = null;
  generations: ReadonlyArray<EssenceGeneration> = Object.freeze([]);
  competition: BirthCompetitionResult | null = null;
  inheritedBehaviors: ReadonlyMap<
    number,
    ReadonlyArray<Readonly<BehaviorInstance>>
  > = new Map();
  acceptedBirths: ReadonlyMap<number, AcceptedBirth> = new Map();
  dyingEntityIds: ReadonlySet<number> = new Set();

  reset(cycle: number, snapshot: EvolutionSnapshot): void {
    this.cycle = cycle;
    this.snapshot = snapshot;
    this.generations = Object.freeze([]);
    this.competition = null;
    this.inheritedBehaviors = new Map();
    this.acceptedBirths = new Map();
    this.dyingEntityIds = new Set();
  }
}

export const EvolutionPipelineResource = defineResource<EvolutionPipeline>(
  "plants.evolution-pipeline",
);
