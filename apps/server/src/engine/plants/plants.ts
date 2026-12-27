import type { CellIndex } from "@/shared/content/map/grid";

/**
 * Ce que les règles des plantes se passent d'un système à l'autre pendant un
 * pas. Vide entre deux pas.
 */
export interface PlantsState {
  /**
   * Cases dont la cellule est condamnée par l'évolution ou la météo, dans
   * l'ordre des condamnations. Elles restent en vie jusqu'à la règle de mort
   * du même pas, qui exécute leurs effets de mort puis les retire.
   */
  condemned: Set<CellIndex>;
}

export function createPlants(): PlantsState {
  return { condemned: new Set() };
}
