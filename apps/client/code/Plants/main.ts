import type { CellBehaviorDefinition } from "@/shared/content/behaviors";
import type { GridKind } from "@/shared/content/map/grid";
import { createBehaviorCatalog } from "@/shared/content/catalogs/BehaviorCatalog";
import { createEssenceCatalog } from "@/shared/content/catalogs/EssenceCatalog";
import { InnateModifierSourceResource } from "../Attributes/main";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { PLANTS_INNATE_MODIFIER_SOURCE } from "./Behaviors/Modifiers/InnateModifiers";
import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import {
  BehaviorCatalog,
  BehaviorCatalogResource,
} from "./Resources/BehaviorCatalog.resource";
import {
  EssenceCatalog,
  EssenceCatalogResource,
} from "./Resources/EssenceCatalog.resource";
import {
  PlantsBalance,
  PlantsBalanceResource,
  type PlantsBalanceConfig,
} from "./Resources/PlantsBalance.resource";

export interface PlantsFeatureOptions {
  readonly contentBehaviors?: ReadonlyArray<Readonly<CellBehaviorDefinition>>;
  readonly balance?: PlantsBalanceConfig;
  /** Type de grille de la partie ; carrée par défaut. */
  readonly gridKind?: GridKind;
}

/**
 * Ce que le client sait des plantes : les catalogues de comportements et
 * d'essences, l'équilibrage, et d'où viennent les modificateurs innés d'une
 * cellule. Requiert Attributes. Les règles qui font vivre les cellules sont
 * dans `apps/server/src/engine/plants`.
 */
export function installPlantsState(
  runtime: GameRuntime,
  options: PlantsFeatureOptions = {},
): void {
  const behaviors = createBehaviorCatalog(
    options.contentBehaviors,
    options.gridKind,
  );
  const essences = createEssenceCatalog(behaviors);
  runtime
    .addResource(BehaviorCatalogResource, behaviors)
    .addResource(EssenceCatalogResource, essences)
    .addResource(PlantsBalanceResource, new PlantsBalance(options.balance))
    .addResource(InnateModifierSourceResource, PLANTS_INNATE_MODIFIER_SOURCE);
}

export { BehaviorCatalog, BehaviorCatalogResource };
export { createBehaviorCatalog, createEssenceCatalog };
export { EssenceCatalog, EssenceCatalogResource };
export { PlantsBalanceResource, type PlantsBalanceConfig };
export { toBehaviorInstance };
export { PLANTS_INNATE_MODIFIER_SOURCE };
export { EssenceRefComponentType } from "./Components/EssenceRef.component";
export {
  BehaviorSetComponentType,
  type BehaviorInstance,
} from "./Components/BehaviorSet.component";
export {
  plantCellBehaviors,
  plantCellReplicaComponents,
} from "./Storage/plantCellComponents";
export {
  createCellGrowthReader,
  effectiveReproductionPoints,
} from "./Utilities/CellGrowth";
export {
  createBehaviorDisplayReader,
  NO_BEHAVIOR_DISPLAYS,
} from "./Utilities/BehaviorDisplays";
export { LifecycleStateComponentType } from "./Components/LifecycleState.component";
