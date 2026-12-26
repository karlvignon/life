import {
  behaviorsActive,
  cellGrowth,
  effectiveReproductionPoints,
  GROWN,
  type CellGrowth,
} from "@/server/src/content/growth";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { LifecycleStateComponentType } from "../Components/LifecycleState.component";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";
import { PlantsBalanceResource } from "../Resources/PlantsBalance.resource";

export { behaviorsActive, effectiveReproductionPoints, type CellGrowth };

/**
 * Lecteur de l'état de pousse des cellules pour le cycle courant. Sans données
 * d'équilibrage (simulation isolée), toute cellule est adulte.
 */
export function createCellGrowthReader(
  world: World,
): (entity: EntityId) => CellGrowth {
  const balance = world.resources.tryGet(PlantsBalanceResource);
  if (!balance) return () => GROWN;
  const essences = world.resources.get(EssenceCatalogResource);
  const cycle = world.resources.tryGet(SimulationStepResource)?.cycle ?? 0;

  return (entity) => {
    const lifecycle = world.getComponent(entity, LifecycleStateComponentType);
    const essenceRef = world.getComponent(entity, EssenceRefComponentType);
    if (!lifecycle || !essenceRef) return GROWN;
    return cellGrowth(
      lifecycle.bornAtCycle,
      cycle,
      balance.getGrowthCycles(essences.get(essenceRef.essenceId).familyId),
    );
  };
}
