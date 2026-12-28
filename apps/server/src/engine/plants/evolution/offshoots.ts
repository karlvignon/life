import type { MapGrid } from "@/shared/content/map/grid";
import { drawFreeTile, tileDraw } from "./adjacentTile";
import type {
  AcceptedBirth,
  BirthCompetitionResult,
  EvolutionCellSnapshot,
} from "./types";

/**
 * Second tour des naissances : quand une naissance acceptée en appelle
 * d'autres (`EvolutionBirth.offshoots`), chacun de ses parents fait un rejeton
 * à côté de lui, au même cycle.
 *
 * Il vient après la compétition : une naissance perdue n'en entraîne aucune,
 * et un rejeton ne prend jamais la case d'une naissance arbitrée. Son prix est
 * celui que le parent vient de payer ; sans place, il lui est rendu.
 */
export function resolveOffshoots(
  competition: BirthCompetitionResult,
  grid: MapGrid,
  cells: ReadonlyArray<EvolutionCellSnapshot>,
  cycle: number,
): BirthCompetitionResult {
  const blooms = [...competition.acceptedBirths.values()].filter(
    ({ offshoots }) => offshoots !== undefined,
  );
  if (blooms.length === 0) return competition;

  const byIndex = new Map(cells.map((cell) => [cell.index, cell]));
  const accepted = new Map<number, AcceptedBirth>(competition.acceptedBirths);
  const costs = new Map(competition.reproductionCosts);
  const remaining = new Map(competition.remainingReproduction);

  // Une case voulue par deux floraisons va à la première servie : leur ordre
  // est tiré à chaque cycle, pour n'avantager aucun côté de la carte.
  blooms.sort(
    (left, right) =>
      tileDraw(left.index, cycle) - tileDraw(right.index, cycle) ||
      left.index - right.index,
  );
  for (const { essenceId, teamId, offshoots, parentContributions } of blooms) {
    for (const contribution of parentContributions) {
      const { index: parent, paidPoints } = contribution;
      const tile = drawFreeTile(
        grid,
        parent,
        offshoots!,
        (index) => !byIndex.has(index) && !accepted.has(index),
        cycle,
      );
      if (tile === undefined) {
        remaining.set(parent, remaining.get(parent)! + paidPoints);
        costs.set(parent, costs.get(parent)! - paidPoints);
        continue;
      }
      accepted.set(tile, {
        index: tile,
        parentIndices: [parent],
        essenceId,
        teamId,
        // Le rejeton est au joueur de son parent, pas à celui de la floraison.
        playerId: byIndex.get(parent)!.playerId,
        parentContributions: [contribution],
      });
    }
  }
  return {
    acceptedBirths: accepted,
    reproductionCosts: costs,
    remainingReproduction: remaining,
  };
}
