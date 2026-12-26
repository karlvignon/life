/** Durée de pousse en cycles, par identifiant de famille. */
export type GrowthCyclesByFamily = Readonly<Record<string, number>>;

/**
 * Durée de pousse de chaque famille au lancement d'une partie : nombre de
 * cycles entre l'apparition d'une cellule et sa taille adulte. Une famille
 * absente est adulte dès son apparition.
 */
export const DEFAULT_FAMILY_GROWTH_CYCLES: GrowthCyclesByFamily = Object.freeze(
  {
    mushroom: 3,
    flora: 5,
    tree: 8,
  },
);

/** Toutes les familles adultes dès leur apparition. */
export const NO_GROWTH_CYCLES: GrowthCyclesByFamily = Object.freeze(
  Object.fromEntries(
    Object.keys(DEFAULT_FAMILY_GROWTH_CYCLES).map((familyId) => [familyId, 0]),
  ),
);

/** Cycles écoulés depuis l'apparition d'une cellule. */
export function growthAge(bornAtCycle: number, cycle: number): number {
  return Math.max(0, cycle - bornAtCycle);
}

/** Vrai dès que la cellule a atteint sa taille adulte. */
export function isGrown(age: number, growthCycles: number): boolean {
  return age >= growthCycles;
}

/**
 * Part de la taille adulte atteinte, dans ]0, 1] : une cellule qui vient
 * d'apparaître est déjà visible, et vaut 1 une fois adulte.
 */
export function growthRatio(age: number, growthCycles: number): number {
  if (isGrown(age, growthCycles)) return 1;
  return (age + 1) / (growthCycles + 1);
}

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

/** Pousse d'une cellule adulte dès son apparition. */
export const GROWN: CellGrowth = Object.freeze({
  age: 0,
  growthCycles: 0,
  ratio: 1,
  grown: true,
});

/** Pousse d'une cellule née à `bornAtCycle`, d'une famille de cette durée. */
export function cellGrowth(
  bornAtCycle: number,
  cycle: number,
  growthCycles: number,
): CellGrowth {
  if (growthCycles === 0) return GROWN;
  const age = growthAge(bornAtCycle, cycle);
  return {
    age,
    growthCycles,
    ratio: growthRatio(age, growthCycles),
    grown: isGrown(age, growthCycles),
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
