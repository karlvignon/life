import { PlantsBalanceResource } from "../../Plants/Resources/PlantsBalance.resource";
import { growthAge, growthRatio, isGrown } from "@/shared/contracts/Growth";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { LifecycleStateComponentType } from "../Components/LifecycleState.component";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";

/** État de pousse d'une cellule au cycle courant. */
export interface CellGrowth {
  /** Cycles écoulés depuis son apparition. */
  readonly age: number;
  /** Durée de pousse de sa famille. */
  readonly growthCycles: number;
  /** Part de la taille adulte atteinte, dans ]0, 1]. */
  readonly ratio: number;
  /**
   * Faux tant qu'elle pousse : sa reproductibilité vaut alors 0 et ses
   * comportements sont sans effet.
   */
  readonly grown: boolean;
}

const GROWN: CellGrowth = Object.freeze({
  age: 0,
  growthCycles: 0,
  ratio: 1,
  grown: true,
});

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
    const growthCycles = balance.getGrowthCycles(
      essences.get(essenceRef.essenceId).familyId,
    );
    if (growthCycles === 0) return GROWN;
    const age = growthAge(lifecycle.bornAtCycle, cycle);
    return {
      age,
      growthCycles,
      ratio: growthRatio(age, growthCycles),
      grown: isGrown(age, growthCycles),
    };
  };
}

/**
 * Vrai quand les comportements de la cellule (effets de naissance, de cycle
 * et de mort, modificateurs innés dont la portée de semis) agissent : jamais
 * tant qu'elle pousse.
 */
export function behaviorsActive(growth: CellGrowth): boolean {
  return growth.grown;
}

/** Reproductibilité effective : nulle tant que la cellule pousse. */
export function effectiveReproductionPoints(
  growth: CellGrowth,
  points: number,
): number {
  return growth.grown ? points : 0;
}
