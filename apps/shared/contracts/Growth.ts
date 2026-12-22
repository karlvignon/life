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
