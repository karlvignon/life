import type { EssenceId } from "@/shared/contracts/Essence";
import type { CellIndex } from "@/shared/contracts/Grid";
import type {
  AcceptedBirth,
  EssenceGeneration,
  EvolutionCellSnapshot,
} from "./EvolutionTypes";

/** Cases occupées après le pas : survivantes de chaque essence et naissances acceptées. */
export function mergeGenerations(
  cells: ReadonlyArray<EvolutionCellSnapshot>,
  generations: ReadonlyArray<EssenceGeneration>,
  births: ReadonlyMap<CellIndex, AcceptedBirth>,
): ReadonlyMap<CellIndex, EssenceId> {
  const outputs = new Map<string, ReadonlySet<CellIndex>>();
  for (const generation of generations) {
    outputs.set(
      `${generation.essenceId}\u0000${generation.teamId}`,
      generation.outputIndices,
    );
  }
  const next = new Map<CellIndex, EssenceId>();
  for (const cell of cells) {
    if (outputs.get(`${cell.essenceId}\u0000${cell.teamId}`)?.has(cell.index)) {
      next.set(cell.index, cell.essenceId);
    }
  }
  for (const [index, birth] of births)
    if (!next.has(index)) next.set(index, birth.essenceId);
  return next;
}
