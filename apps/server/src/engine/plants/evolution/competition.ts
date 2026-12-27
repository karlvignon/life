import type { CellIndex } from "@/shared/content/map/grid";
import type { PlayerId } from "@/shared/content/players";
import type { TeamId } from "@/shared/content/teams";
import type { EssenceCatalog } from "@/shared/content/catalogs/EssenceCatalog";
import type {
  AcceptedBirth,
  BirthCompetitionResult,
  EssenceGeneration,
  EvolutionBirth,
  EvolutionCellSnapshot,
} from "./types";

/**
 * Arbitre les naissances proposées sur une même case et fait payer les
 * parents. Règles détaillées : `plants/BIRTH_COMPETITION.md`.
 */
export function resolveBirthCompetition(
  generations: ReadonlyArray<EssenceGeneration>,
  cells: ReadonlyArray<EvolutionCellSnapshot>,
  cycle: number,
  essences: EssenceCatalog,
): BirthCompetitionResult {
  const remaining = new Map(
    cells.map((cell) => [cell.index, cell.reproductionPoints]),
  );
  const byIndex = new Map(cells.map((cell) => [cell.index, cell]));
  const claims = new Map<
    CellIndex,
    Array<{ generation: EssenceGeneration; birth: EvolutionBirth }>
  >();
  for (const generation of generations) {
    for (const birth of generation.births) {
      const values = claims.get(birth.index) ?? [];
      values.push({ generation, birth });
      claims.set(birth.index, values);
    }
  }
  const accepted = new Map<CellIndex, AcceptedBirth>();
  const costs = new Map<CellIndex, number>();
  for (const birthIndex of [...claims.keys()].sort((a, b) => a - b)) {
    const payableByTeam = new Map<
      TeamId,
      { generation: EssenceGeneration; birth: EvolutionBirth }
    >();
    for (const claim of claims.get(birthIndex)!) {
      if (payableByTeam.has(claim.generation.teamId)) continue;
      const cost = essences.get(claim.generation.essenceId).reproductionCost;
      const parents = [...new Set(claim.birth.parentIndices)];
      if (
        parents.length > 0 &&
        parents.every(
          (index) =>
            byIndex.get(index)?.teamId === claim.generation.teamId &&
            (remaining.get(index) ?? -Infinity) >= cost,
        )
      )
        payableByTeam.set(claim.generation.teamId, claim);
    }
    const ranked = [...payableByTeam.values()]
      .map((claim) => ({
        claim,
        strength: claimStrength(claim.birth.parentIndices, remaining),
      }))
      .sort((left, right) => compareStrength(right.strength, left.strength));
    if (
      ranked.length === 0 ||
      (ranked[1] &&
        compareStrength(ranked[0].strength, ranked[1].strength) === 0)
    )
      continue;
    const winner = ranked[0].claim;
    const parents = [...new Set(winner.birth.parentIndices)];
    const playerId = selectPlayer(
      parents,
      byIndex,
      remaining,
      cycle,
      birthIndex,
    );
    if (!playerId) continue;
    const cost = essences.get(winner.generation.essenceId).reproductionCost;
    for (const index of parents) {
      remaining.set(index, remaining.get(index)! - cost);
      costs.set(index, (costs.get(index) ?? 0) + cost);
    }
    accepted.set(birthIndex, {
      ...winner.birth,
      essenceId: winner.generation.essenceId,
      teamId: winner.generation.teamId,
      playerId,
      parentContributions: parents.map((index) => ({
        index,
        paidPoints: cost,
      })),
    });
  }
  return {
    acceptedBirths: accepted,
    reproductionCosts: costs,
    remainingReproduction: remaining,
  };
}

function claimStrength(
  indices: ReadonlyArray<CellIndex>,
  remaining: ReadonlyMap<CellIndex, number>,
) {
  const parents = [...new Set(indices)];
  return {
    parentCount: parents.length,
    reproduction: parents.reduce(
      (sum, index) => sum + (remaining.get(index) ?? 0),
      0,
    ),
  };
}

function compareStrength(
  left: { parentCount: number; reproduction: number },
  right: { parentCount: number; reproduction: number },
): number {
  return (
    left.parentCount - right.parentCount ||
    left.reproduction - right.reproduction
  );
}

function selectPlayer(
  parents: ReadonlyArray<CellIndex>,
  cells: ReadonlyMap<CellIndex, EvolutionCellSnapshot>,
  remaining: ReadonlyMap<CellIndex, number>,
  cycle: number,
  birthIndex: number,
): PlayerId | null {
  const scores = new Map<
    PlayerId,
    { parentCount: number; reproduction: number }
  >();
  for (const index of parents) {
    const playerId = cells.get(index)?.playerId;
    if (!playerId) return null;
    const score = scores.get(playerId) ?? { parentCount: 0, reproduction: 0 };
    score.parentCount++;
    score.reproduction += remaining.get(index) ?? 0;
    scores.set(playerId, score);
  }
  const ranked = [...scores]
    // Ordre des unités de code, pas celui de la langue du système : le
    // départage est le même sur toutes les machines.
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .sort(([, left], [, right]) => compareStrength(right, left));
  if (ranked.length === 0) return null;
  const best = ranked[0][1];
  const tied = ranked.filter(([, score]) => compareStrength(score, best) === 0);
  return tied[(cycle + birthIndex) % tied.length][0];
}
