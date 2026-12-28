import { createInitialCellState } from "@/shared/content/essenceDefinitions";
import { unpackIndex } from "@/shared/content/map/grid";
import { effectiveReproductionPoints } from "@/shared/content/growth";
import { applyEffect } from "../attributes/effects";
import { currentAttribute } from "../attributes/current";
import {
  createCell,
  gridOf,
  heritageOf,
  indexOf,
  insertCell,
  touchCell,
} from "../board/board";
import { matchContent } from "../content";
import { resolveBirthCompetition } from "../plants/evolution/competition";
import { computeEvolutionGenerations } from "../plants/evolution/generations";
import { inheritBehaviorSet } from "../plants/evolution/inheritance";
import { resolveOffshoots } from "../plants/evolution/offshoots";
import { mergeGenerations } from "../plants/evolution/merge";
import {
  afterRunnerBirth,
  withBirthState,
} from "../plants/evolution/waypointRun";
import type {
  EvolutionCellSnapshot,
  EvolutionSnapshot,
} from "../plants/evolution/types";
import { growthOf } from "../plants/growth";
import type { MatchState } from "../types";

/**
 * Fait passer les cellules d'une génération à la suivante, une fois par
 * cycle, à partir d'un instantané figé :
 *
 * 1. chaque essence propose ses naissances et ses morts ;
 * 2. les naissances qui visent la même case sont arbitrées, et leurs parents
 *    paient ; une floraison gagnée donne en plus un rejeton par parent ;
 * 3. chaque nouveau-né hérite des comportements d'un parent, sauf l'état
 *    que la règle de sa naissance lui donne elle-même : celui-là quitte ses
 *    parents pour lui (la tête d'une course, par exemple) ;
 * 4. les survivantes paient, les autres sont condamnées, les nouveau-nés
 *    apparaissent.
 *
 * Une condamnée reste en vie jusqu'à la règle de mort du même pas, qui
 * exécute ses effets de mort avant de la retirer.
 */
export function evolutionSystem(state: MatchState): void {
  if (!state.clock.cycleOpened) return;
  const { board } = state;
  const { essences, behaviors, balance } = matchContent(state);
  const cycle = state.clock.cycle;

  const cells: EvolutionCellSnapshot[] = [];
  for (const cell of board.cells.values()) {
    cells.push({
      index: indexOf(board, cell.x, cell.y),
      essenceId: cell.essenceId,
      // Une cellule qui pousse ne peut payer aucune naissance.
      reproductionPoints: effectiveReproductionPoints(
        growthOf(state, cell),
        currentAttribute(state, cell, "reproductionPoints"),
      ),
      playerId: cell.playerId,
      teamId: cell.teamId,
      behaviors: heritageOf(cell),
      bornAtCycle: cell.bornAtCycle,
      adultAtCycle:
        cell.bornAtCycle +
        balance.getGrowthCycles(essences.get(cell.essenceId).familyId),
    });
  }
  const snapshot: EvolutionSnapshot = {
    grid: gridOf(board),
    cycle,
    cells,
    waypoints: board.waypoints,
  };

  const generations = computeEvolutionGenerations(
    snapshot,
    essences,
    behaviors,
    { birthShapeOf: (familyId) => balance.getBirthShape(familyId) },
  );
  const competition = resolveOffshoots(
    resolveBirthCompetition(generations, cells, cycle, essences),
    snapshot.grid,
    cells,
    cycle,
  );
  const snapshotByIndex = new Map(cells.map((cell) => [cell.index, cell]));
  const next = mergeGenerations(cells, generations, competition.acceptedBirths);

  // Seule une cellule adulte paie, et seulement si elle survit. Le coût est
  // un effet comme un autre.
  for (const { index } of cells) {
    const cost = competition.reproductionCosts.get(index) ?? 0;
    if (cost === 0 || !next.has(index)) continue;
    const cell = board.cells.get(index)!;
    applyEffect(
      state,
      { type: "attribute:add", attribute: "reproductionPoints", value: -cost },
      { x: cell.x, y: cell.y, cell },
    );
  }

  for (const { index } of cells) {
    if (!next.has(index)) state.plants.condemned.add(index);
  }

  for (const [index, birth] of competition.acceptedBirths) {
    if (snapshotByIndex.has(index)) continue;
    const inherited = inheritBehaviorSet(
      birth.parentContributions,
      snapshotByIndex,
      cycle,
      index,
      behaviors,
    );
    const { behaviorState } = birth;
    if (behaviorState) {
      // Cet état passe au nouveau-né : ses parents ne le portent plus.
      for (const parentIndex of birth.parentIndices) {
        const parent = board.cells.get(parentIndex);
        const spent =
          parent &&
          afterRunnerBirth(parent.behaviors, behaviorState.behaviorId);
        if (!parent || !spent) continue;
        // La liste se remplace, jamais ne se modifie.
        parent.behaviors = spent;
        touchCell(board, parent);
      }
    }
    const initial = createInitialCellState(essences.get(birth.essenceId));
    insertCell(
      board,
      createCell(
        board,
        {
          ...unpackIndex(index, board.width),
          essenceId: birth.essenceId,
          life: initial.life,
          maximumLife: initial.maximumLife,
          // Le nouveau-né part avec ce qu'il reste au moins doté des parents.
          reproductionPoints: Math.min(
            ...birth.parentIndices.map((parent) =>
              competition.remainingReproduction.get(parent)!,
            ),
          ),
          playerId: birth.playerId,
          teamId: birth.teamId,
          behaviors: behaviorState
            ? withBirthState(inherited, behaviorState)
            : inherited,
          origin: "evolution",
        },
        cycle,
      ),
    );
  }
}
