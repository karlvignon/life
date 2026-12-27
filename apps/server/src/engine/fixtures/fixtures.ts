import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import { createInitialCellState } from "@/shared/content/essenceDefinitions";
import {
  SACRED_TREE_FIXTURE,
  SPAWN_FIXTURE,
  type FixtureDefinition,
} from "@/shared/content/fixtures";
import type { CellIndex } from "@/shared/content/map/grid";
import type { MatchLayout } from "@/shared/content/matchLayout";
import { NEUTRAL_PLAYER_ID, type PlayerId } from "@/shared/content/players";
import { NEUTRAL_TEAM_ID, type TeamId } from "@/shared/content/teams";
import {
  createCell,
  indexOf,
  insertCell,
  isInside,
  type CellSeed,
} from "../board/board";
import { matchContent } from "../content";
import { placePickup } from "../loots/loots";
import type { MatchState } from "../types";

interface Owner {
  readonly playerId: PlayerId;
  readonly teamId: TeamId;
}

const NOBODY: Owner = Object.freeze({
  playerId: NEUTRAL_PLAYER_ID,
  teamId: NEUTRAL_TEAM_ID,
});

/**
 * Pose les fixtures de départ : le spawn de chaque joueur, à lui, et les
 * sacred-trees, à personne ; puis les premiers pickups. Tout ou rien : une disposition fausse (joueur
 * inconnu, case hors grille, visée deux fois ou déjà occupée) lève une
 * erreur sans rien poser. Les cases, elles, sont choisies par qui lance la
 * partie (`planMatchLayout`) : le moteur ne tire aucun aléa.
 *
 * La disposition est gardée dans l'état : une carte vidée (`clearMap`)
 * retrouve ses fixtures, les sacred-trees de nouveau à personne, et ses
 * pickups de départ.
 */
export function placeStartingFixtures(
  state: MatchState,
  layout: MatchLayout,
): void {
  const { board } = state;
  const { essences } = matchContent(state);

  // 1. Vérifications : aucune modification de l'état ici.
  const seeds: CellSeed[] = [];
  const visited = new Set<CellIndex>();
  /** Réserve la case, ou lève une erreur si elle ne peut rien recevoir. */
  const claim = (what: string, x: number, y: number): CellIndex => {
    if (
      !Number.isSafeInteger(x) ||
      !Number.isSafeInteger(y) ||
      !isInside(board, x, y)
    ) {
      throw new RangeError(`${what} (${x},${y}) is outside the grid`);
    }
    const index = indexOf(board, x, y);
    if (visited.has(index) || board.cells.has(index)) {
      throw new RangeError(`${what} (${x},${y}) is not free`);
    }
    visited.add(index);
    return index;
  };
  const plan = (
    fixture: FixtureDefinition,
    x: number,
    y: number,
    owner: Owner,
  ): void => {
    claim(`Fixture ${fixture.id}`, x, y);
    seeds.push({
      x,
      y,
      essenceId: fixture.essenceId,
      ...createInitialCellState(essences.get(fixture.essenceId)),
      playerId: owner.playerId,
      teamId: owner.teamId,
      rotationDegrees: 0,
      behaviors: fixture.behaviors.map(toBehaviorInstance),
      origin: "fixture",
    });
  };
  for (const { playerId, x, y } of layout.spawns) {
    const player = state.players.get(playerId);
    if (!player) throw new RangeError(`Unknown player: ${playerId}`);
    plan(SPAWN_FIXTURE, x, y, { playerId, teamId: player.teamId });
  }
  for (const { x, y } of layout.sacredTrees) {
    plan(SACRED_TREE_FIXTURE, x, y, NOBODY);
  }
  const pickups = (layout.pickups?.sites ?? []).map(({ x, y, kind }) => ({
    index: claim(`Pickup ${kind}`, x, y),
    kind,
  }));

  // 2. Modifications : ne peuvent plus échouer.
  for (const seed of seeds) {
    insertCell(board, createCell(board, seed, state.clock.cycle));
  }
  for (const { index, kind } of pickups) placePickup(state.loots, index, kind);
  state.loots.seed = layout.pickups?.seed ?? null;
  // Gardée en copie : `clearMap` repose la même.
  state.layout = {
    spawns: layout.spawns.map(({ playerId, x, y }) => ({ playerId, x, y })),
    sacredTrees: layout.sacredTrees.map(({ x, y }) => ({ x, y })),
    ...(layout.pickups && {
      pickups: {
        sites: layout.pickups.sites.map(({ x, y, kind }) => ({ x, y, kind })),
        seed: layout.pickups.seed,
      },
    }),
  };
}
