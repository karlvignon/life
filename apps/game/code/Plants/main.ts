import type {
  BehaviorDefinition,
  CellBehaviorDefinition,
} from "@/shared/contracts/Behavior";
import { InnateModifierSourceResource } from "../Attributes/main";
import { installSimulationStep } from "../Core/main";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { toBehaviorInstance } from "./Behaviors/toBehaviorInstance";
import {
  PlantsBalance,
  PlantsBalanceResource,
  type PlantsBalanceConfig,
} from "./Resources/PlantsBalance.resource";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "./Definitions/catalogs/builtinBehaviors";
import { BUILTIN_ESSENCE_DEFINITIONS } from "./Definitions/catalogs/builtinEssences";
import {
  BehaviorCatalog,
  BehaviorCatalogResource,
} from "./Resources/BehaviorCatalog.resource";
import {
  EssenceCatalog,
  EssenceCatalogResource,
} from "./Resources/EssenceCatalog.resource";
import {
  EvolutionPipeline,
  EvolutionPipelineResource,
} from "./Resources/EvolutionPipeline.resource";
import { BehaviorInheritanceSystem } from "./Systems/BehaviorInheritance.system";
import { BirthCompetitionSystem } from "./Systems/BirthCompetition.system";
import { EvolutionSystem } from "./Systems/Evolution.system";
import { GenerationMergeSystem } from "./Systems/GenerationMerge.system";
import { GrowthSystem } from "./Systems/Growth.system";
import { LifecycleSystem } from "./Systems/Lifecycle.system";
import { WeatherEffectSystem } from "./Systems/WeatherEffect.system";
import { PLANTS_INNATE_MODIFIER_SOURCE } from "./Behaviors/Modifiers/InnateModifiers";

export interface PlantsFeatureOptions {
  readonly behaviorCatalog?: BehaviorCatalog;
  readonly essenceCatalog?: EssenceCatalog;
  /** Comportements déclarés par le contenu (cartes) à ajouter au catalogue. */
  readonly contentBehaviors?: ReadonlyArray<Readonly<CellBehaviorDefinition>>;
  readonly balance?: PlantsBalanceConfig;
}

/**
 * Catalogue des comportements intégrés, complété par ceux que déclare le
 * contenu. Une déclaration de contenu remplace l'intégré de même identifiant.
 */
export function createBehaviorCatalog(
  contentBehaviors: ReadonlyArray<Readonly<CellBehaviorDefinition>> = [],
): BehaviorCatalog {
  const definitions = new Map<string, BehaviorDefinition>(
    BUILTIN_BEHAVIOR_DEFINITIONS.map((definition) => [
      definition.id,
      definition,
    ]),
  );
  for (const definition of contentBehaviors) {
    definitions.set(definition.id, definition);
  }
  return new BehaviorCatalog([...definitions.values()]);
}

/** Catalogue des essences intégrées, validé contre un catalogue de comportements. */
export function createEssenceCatalog(
  behaviors: BehaviorCatalog = createBehaviorCatalog(),
): EssenceCatalog {
  return new EssenceCatalog(BUILTIN_ESSENCE_DEFINITIONS, behaviors);
}

/** Installe les catalogues et le pipeline de simulation des plantes. */
export function registerPlantsFeature(
  runtime: GameRuntime,
  options: PlantsFeatureOptions = {},
): void {
  const behaviors =
    options.behaviorCatalog ?? createBehaviorCatalog(options.contentBehaviors);
  const essences = options.essenceCatalog ?? createEssenceCatalog(behaviors);
  runtime
    .addResource(BehaviorCatalogResource, behaviors)
    .addResource(EssenceCatalogResource, essences)
    .addResource(PlantsBalanceResource, new PlantsBalance(options.balance))
    .addResource(EvolutionPipelineResource, new EvolutionPipeline())
    .addResource(InnateModifierSourceResource, PLANTS_INNATE_MODIFIER_SOURCE);
  // Le pas de simulation conditionne tout le pipeline : sans Core (test
  // isolé), Plants installe la porte elle-même.
  installSimulationStep(runtime);
  runtime
    .addSystem(new EvolutionSystem())
    .addSystem(new GrowthSystem())
    .addSystem(new BirthCompetitionSystem())
    .addSystem(new BehaviorInheritanceSystem())
    .addSystem(new GenerationMergeSystem())
    .addSystem(new LifecycleSystem())
    .addSystem(new WeatherEffectSystem());
}

export { BehaviorCatalog, BehaviorCatalogResource };
export { EssenceCatalog, EssenceCatalogResource };
export { PlantsBalanceResource, type PlantsBalanceConfig };
export { toBehaviorInstance };
export { PLANTS_INNATE_MODIFIER_SOURCE };
export type { EssenceDefinition } from "./Definitions/EssenceDefinition";
export { EssenceRefComponentType } from "./Components/EssenceRef.component";
export {
  BehaviorSetComponentType,
  type BehaviorInstance,
} from "./Components/BehaviorSet.component";
export {
  plantCellBehaviors,
  plantCellComponents,
} from "./Storage/plantCellComponents";
export {
  createCellGrowthReader,
  effectiveReproductionPoints,
} from "./Utilities/CellGrowth";
export {
  LifecycleStateComponentType,
  NewbornTag,
} from "./Components/LifecycleState.component";
