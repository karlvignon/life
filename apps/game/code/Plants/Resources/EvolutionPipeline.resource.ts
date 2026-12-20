import { defineResource } from "../../Core/ECS/ComponentType";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { BehaviorInstance } from "../Components/BehaviorSet.component";
import type {
  AcceptedBirth,
  BirthCompetitionResult,
  EssenceGeneration,
  EvolutionSnapshot,
} from "../Utilities/EvolutionAlgorithms";

/** Données transitoires d'un pas de simulation, partagées par les systèmes Plants. */
export class EvolutionPipeline {
  /** Dernier cycle pour lequel un pas de simulation a été lancé. */
  cycle = -1;
  /** Vrai uniquement pendant la frame qui exécute le pas du cycle courant. */
  stepActive = false;
  snapshot: EvolutionSnapshot | null = null;
  generations: ReadonlyArray<EssenceGeneration> = Object.freeze([]);
  competition: BirthCompetitionResult | null = null;
  inheritedBehaviors: ReadonlyMap<
    number,
    ReadonlyArray<Readonly<BehaviorInstance>>
  > = new Map();
  acceptedBirths: ReadonlyMap<number, AcceptedBirth> = new Map();
  /** Entités condamnées par l'évolution ou la météo, détruites par Lifecycle. */
  dying: Set<EntityId> = new Set();

  reset(cycle: number, snapshot: EvolutionSnapshot): void {
    this.cycle = cycle;
    this.snapshot = snapshot;
    this.generations = Object.freeze([]);
    this.competition = null;
    this.inheritedBehaviors = new Map();
    this.acceptedBirths = new Map();
    this.dying = new Set();
  }
}

export const EvolutionPipelineResource = defineResource<EvolutionPipeline>(
  "plants.evolution-pipeline",
);
