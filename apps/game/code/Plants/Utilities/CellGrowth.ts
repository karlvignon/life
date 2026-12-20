import { growthAge, growthRatio, isGrown } from "@/shared/contracts/Growth";
import { SimulationCycleResource } from "../../Core/Contracts/Cell.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { GameBalanceResource } from "../../Core/Runtime/RuntimeResources";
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
  /** Faux tant qu'elle pousse : sa reproductibilité vaut alors 0. */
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
  const balance = world.resources.tryGet(GameBalanceResource);
  if (!balance) return () => GROWN;
  const essences = world.resources.get(EssenceCatalogResource);
  const cycle = world.resources.tryGet(SimulationCycleResource)?.current ?? 0;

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

/** Reproductibilité effective : nulle tant que la cellule pousse. */
export function effectiveReproductionPoints(
  growth: CellGrowth,
  points: number,
): number {
  return growth.grown ? points : 0;
}
