import type { CellIndex } from "@/shared/content/map/grid";

/** Pouvoir donné par une carte à une cellule, pas encore déclenché. */
export interface PendingGraft {
  readonly index: CellIndex;
  /** La cellule greffée : une autre a pu prendre sa case depuis. */
  readonly lifeId: string;
  readonly behaviorId: string;
  /** Ses effets d'apparition ont eu lieu : il n'attend plus que la naissance. */
  appeared: boolean;
}

/** Ce que les règles des plantes se passent d'un système à l'autre. */
export interface PlantsState {
  /**
   * Cases dont la cellule est condamnée par l'évolution ou la météo, dans
   * l'ordre des condamnations. Elles restent en vie jusqu'à la règle de mort
   * du même pas, qui exécute leurs effets de mort puis les retire. Vide entre
   * deux pas.
   */
  condemned: Set<CellIndex>;
  /**
   * Pouvoirs greffés dont les effets de naissance n'ont pas eu lieu, dans
   * l'ordre des cartes jouées : jusqu'à la règle de vie du même pas, ou
   * jusqu'à la taille adulte d'une cellule qui pousse.
   */
  grafts: PendingGraft[];
}

export function createPlants(): PlantsState {
  return { condemned: new Set(), grafts: [] };
}
