import type { CellIndex } from "@/shared/content/map/grid";
import type { BehaviorInstance } from "@/shared/content/behaviors";
import type { BehaviorCatalog } from "@/shared/content/catalogs/BehaviorCatalog";
import type { EvolutionCellSnapshot } from "./types";
import { inheritBehaviorState } from "./relativeSequence";

/**
 * Comportements du nouveau-né : ceux du parent qui a le plus payé, départagé
 * de façon déterministe par le cycle et la case.
 */
export function inheritBehaviorSet(
  parents: ReadonlyArray<Readonly<{ index: CellIndex; paidPoints: number }>>,
  cells: ReadonlyMap<CellIndex, EvolutionCellSnapshot>,
  cycle: number,
  birthIndex: CellIndex,
  catalog: BehaviorCatalog,
): ReadonlyArray<Readonly<BehaviorInstance>> {
  if (parents.length === 0) return Object.freeze([]);
  const highest = Math.max(...parents.map(({ paidPoints }) => paidPoints));
  const tied = parents
    .filter(({ paidPoints }) => paidPoints === highest)
    .sort((a, b) => a.index - b.index);
  const selected = tied[(cycle + birthIndex) % tied.length];
  const parent = cells.get(selected.index);
  if (!parent) return Object.freeze([]);
  return inheritBehaviorInstances(parent.behaviors, catalog);
}

/**
 * Transmet les behaviors héritables d'un parent : le budget d'héritage est
 * décrémenté (sauf budget infini) et la progression avance selon la
 * définition du comportement.
 */
export function inheritBehaviorInstances(
  behaviors: ReadonlyArray<Readonly<BehaviorInstance>>,
  catalog: BehaviorCatalog,
): ReadonlyArray<Readonly<BehaviorInstance>> {
  return Object.freeze(
    behaviors.flatMap((behavior) => {
      if (behavior.inheritanceRemaining === 0) return [];
      const state =
        behavior.state &&
        inheritBehaviorState(behavior.state, catalog.find(behavior.behaviorId));
      return [
        Object.freeze({
          behaviorId: behavior.behaviorId,
          inheritanceRemaining:
            behavior.inheritanceRemaining === -1
              ? -1
              : behavior.inheritanceRemaining - 1,
          // Un état qui ne se transmet pas ne laisse aucune trace.
          ...(state && { state }),
        }),
      ];
    }),
  );
}
