import type { CellRecord } from "../../Core/Contracts/Cell.contract";

/** Ce qu'un test dit d'une cellule ; le reste prend une valeur neutre. */
export type CellSeed = Omit<
  CellRecord,
  "lifeId" | "rotationDegrees" | "behaviors" | "bornAtCycle"
> &
  Partial<CellRecord>;

/** Une cellule telle que le serveur l'envoie, à partir de ce qu'un test en dit. */
export function cellRecord(seed: CellSeed): CellRecord {
  return {
    lifeId: `life:${seed.x}:${seed.y}`,
    rotationDegrees: 0,
    behaviors: [],
    bornAtCycle: 0,
    ...seed,
  };
}
