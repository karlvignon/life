import type { CellBehaviorDefinition } from "@/shared/contracts/Behavior";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import type { BehaviorDefinition } from "./Definitions/BehaviorDefinition";
import {
  toBehaviorDefinition,
  toBehaviorInstance,
} from "./Definitions/behaviorDefinitionFactory";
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

export interface PlantsFeatureOptions {
  readonly behaviorCatalog?: BehaviorCatalog;
  readonly essenceCatalog?: EssenceCatalog;
  /** Comportements déclarés par le contenu (cartes) à ajouter au catalogue. */
  readonly contentBehaviors?: ReadonlyArray<Readonly<CellBehaviorDefinition>>;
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
  for (const input of contentBehaviors) {
    const definition = toBehaviorDefinition(input);
    if (definition) definitions.set(definition.id, definition);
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
    .addResource(EvolutionPipelineResource, new EvolutionPipeline())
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
export { EvolutionPipelineResource };
export { toBehaviorInstance };
export { EvolutionSystem } from "./Systems/Evolution.system";
export { BirthCompetitionSystem } from "./Systems/BirthCompetition.system";
export { BehaviorInheritanceSystem } from "./Systems/BehaviorInheritance.system";
export { GenerationMergeSystem } from "./Systems/GenerationMerge.system";
export { GrowthSystem } from "./Systems/Growth.system";
export { LifecycleSystem } from "./Systems/Lifecycle.system";
export { WeatherEffectSystem } from "./Systems/WeatherEffect.system";
export type { BehaviorDefinition } from "./Definitions/BehaviorDefinition";
export type { EssenceDefinition } from "./Definitions/EssenceDefinition";
export {
  createInitialCellState,
  defineEssence,
} from "./Definitions/EssenceDefinition";
export { EssenceRefComponentType } from "./Components/EssenceRef.component";
export {
  BehaviorSetComponentType,
  createBehaviorSet,
  type BehaviorInstance,
} from "./Components/BehaviorSet.component";
export {
  LifecycleStateComponentType,
  NewbornComponentType,
} from "./Components/LifecycleState.component";
