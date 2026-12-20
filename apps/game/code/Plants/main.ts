import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "./Definitions/catalogs/builtinBehaviors";
import { BUILTIN_ESSENCE_DEFINITIONS } from "./Definitions/catalogs/builtinEssences";
import {
  BehaviorCatalog,
  BehaviorCatalogResource,
} from "./Resources/BehaviorCatalogResource";
import {
  EssenceCatalog as EssenceDefinitionCatalog,
  EssenceCatalogResource,
} from "./Resources/EssenceCatalogResource";
import {
  EvolutionPipeline,
  EvolutionPipelineResource,
} from "./Resources/EvolutionPipelineResource";
import { BehaviorInheritanceSystem } from "./Systems/BehaviorInheritanceSystem";
import { BirthCompetitionSystem } from "./Systems/BirthCompetitionSystem";
import { EvolutionSystem } from "./Systems/EvolutionSystem";
import { GenerationMergeSystem } from "./Systems/GenerationMergeSystem";
import { LifecycleSystem } from "./Systems/LifecycleSystem";
import { WeatherEffectSystem } from "./Systems/WeatherEffectSystem";

export interface PlantsFeatureOptions {
  readonly behaviorCatalog?: BehaviorCatalog;
  readonly essenceCatalog?: EssenceDefinitionCatalog;
  readonly evolutionAfter?: readonly string[];
}

/** Façade unique d'installation des ressources et systèmes Plants. */
export function registerPlantsFeature(
  runtime: GameRuntime,
  options: PlantsFeatureOptions = {},
): void {
  const behaviors =
    options.behaviorCatalog ??
    new BehaviorCatalog(BUILTIN_BEHAVIOR_DEFINITIONS);
  const essences =
    options.essenceCatalog ??
    new EssenceDefinitionCatalog(BUILTIN_ESSENCE_DEFINITIONS, behaviors);
  runtime
    .addResource(BehaviorCatalogResource, behaviors)
    .addResource(EssenceCatalogResource, essences)
    .addResource(EvolutionPipelineResource, new EvolutionPipeline())
    .addSystem(new EvolutionSystem(options.evolutionAfter))
    .addSystem(new BirthCompetitionSystem())
    .addSystem(new BehaviorInheritanceSystem())
    .addSystem(new GenerationMergeSystem())
    .addSystem(new LifecycleSystem())
    .addSystem(new WeatherEffectSystem());
}

export { BehaviorCatalog, BehaviorCatalogResource };
export { EssenceDefinitionCatalog, EssenceCatalogResource };
export { EvolutionSystem } from "./Systems/EvolutionSystem";
export { BirthCompetitionSystem } from "./Systems/BirthCompetitionSystem";
export { BehaviorInheritanceSystem } from "./Systems/BehaviorInheritanceSystem";
export { GenerationMergeSystem } from "./Systems/GenerationMergeSystem";
export { LifecycleSystem } from "./Systems/LifecycleSystem";
export { WeatherEffectSystem } from "./Systems/WeatherEffectSystem";
export type { BehaviorDefinition } from "./Definitions/BehaviorDefinition";
export type { EssenceDefinition as ImmutableEssenceDefinition } from "./Definitions/EssenceDefinition";
export {
  createInitialCellState,
  defineEssence,
} from "./Definitions/EssenceDefinition";
export { EssenceRefComponentType } from "./Components/EssenceRefComponent";
export {
  BehaviorSetComponentType,
  createBehaviorSet,
} from "./Components/BehaviorSetComponent";
export { LifecycleStateComponentType } from "./Components/LifecycleStateComponent";
export {
  computeEvolutionGenerations,
  inheritBehaviorSet,
  mergeGenerations as mergeDefinitionGenerations,
  resolveBirthCompetition as resolveDefinitionBirthCompetition,
} from "./Systems/EvolutionAlgorithms";

export {
  Essence,
  type EssenceBirth,
  type EssenceDefinition,
  type EssenceEvolutionInput,
  type EssenceEvolutionResult,
  type EssenceProperties,
  type EssencePropertiesDelta,
  type EvolutionBehavior,
  type EvolutionProposal,
  type WeatherBehavior,
} from "./Components/Essences/Essence.component";
export {
  createEssence,
  essenceCatalog,
  EssenceCatalog,
  type EssenceFactory,
} from "./Components/Essences/EssenceCatalog.component";
export {
  BLIND_SEEDING_BEHAVIOR_ID,
  BlindSeeding,
} from "./Components/Behaviors/BlindSeeding.component";
export {
  SEED_RANGE_BEHAVIOR_ID,
  SeedRange,
} from "./Components/Behaviors/SeedRange.component";
export {
  BehaviorInheritanceScore,
  TileBehavior,
  validateInheritanceScore,
} from "./Components/Behaviors/TileBehavior.component";
export {
  BehaviorInheritanceComponent,
  type BehaviorInheritance,
  type BehaviorInheritanceModelConfig,
  type BehaviorInheritanceParent,
} from "./Components/Behaviors/BehaviorInheritance.component";
export {
  createTileBehavior,
  createTileBehaviors,
  tileBehaviorFactory,
  TileBehaviorFactory,
  type TileBehaviorCreator,
  type TileBehaviorType,
} from "./Components/Behaviors/TileBehaviorFactory.component";
export {
  LifecycleEffectsBehavior,
  type LifecycleEffectsBehaviorDefinition,
} from "./Components/Behaviors/LifecycleEffectsBehavior.component";
export {
  FormationHealBehavior,
  type FormationHealBehaviorDefinition,
} from "./Components/Behaviors/FormationHealBehavior.component";
export {
  RELATIVE_BIRTH_SEQUENCE_BEHAVIOR_ID,
  RelativeBirthSequence,
  type BirthSequence,
} from "./Components/Behaviors/RelativeBirthSequence.component";
export {
  DEFAULT_FLORA_COLOR,
  FLORA_BIRTH_PATTERN,
  FloraEssence,
} from "./Components/Essences/Flora/FloraEssence.component";
export {
  DEFAULT_GAME_OF_LIFE_COLOR,
  GameOfLifeEssence,
} from "./Components/Essences/GameOfLife/GameOfLifeEssence.component";
export {
  DEFAULT_HIGHLIFE_COLOR,
  HighLifeEssence,
} from "./Components/Essences/HighLife/HighLifeEssence.component";
export {
  DEFAULT_MUSHROOM_COLOR,
  MUSHROOM_BIRTH_PATTERN,
  MUSHROOM_COLD_LIFE_LOSS,
  MUSHROOM_COLD_THRESHOLD_DEGREES,
  MUSHROOM_WEATHER_REPERCUSSION_INTERVAL,
  MushroomEssence,
} from "./Components/Essences/Mushroom/MushroomEssence.component";
export {
  MUSHROOM_SPROUT_BIRTH_PATTERN,
  MushroomSproutEssence,
} from "./Components/Essences/Mushroom/MushroomSproutEssence.component";
export {
  TURNING_MUSHROOM_BIRTH_SEQUENCE,
  TurningMushroomEssence,
  createTurningMushroomSequenceBehavior,
} from "./Components/Essences/Mushroom/TurningMushroomEssence.component";
export {
  DEFAULT_STATIC_COLOR,
  StaticEssence,
} from "./Components/Essences/Static/StaticEssence.component";
export {
  DEFAULT_TREE_COLOR,
  TREE_BIRTH_PATTERN,
  TREE_NEIGHBOR_DEGREES_MODIFIER,
  TreeEssence,
} from "./Components/Essences/Tree/TreeEssence.component";
export {
  createLifeLikeBehavior,
  type LifeLikeRules,
} from "./Components/Evolution/Behaviors/LifeLikeBehavior.component";
export {
  createPatternBirthBehavior,
  freezeBirthPattern,
  type BirthPattern,
} from "./Components/Evolution/Behaviors/PatternBirthBehavior.component";
export {
  createRelativeSequenceBirthBehavior,
  rotateRelativeOffset,
} from "./Components/Evolution/Behaviors/RelativeSequenceBirthBehavior.component";
export type {
  BirthCause,
  BirthHookContext,
  CycleHookContext,
  DeathCause,
  DeathHookContext,
  EffectSource,
  HookTileSnapshot,
  LifecyclePhase,
  MapEffect,
  MapPosition,
  MapQuery,
} from "./Types/Lifecycle.type";
