import { createInitialCellState } from "@/shared/content/essenceDefinitions";
import type { CellSeed, CellState } from "../board/board";
import { matchContent } from "../content";
import type { MatchState } from "../types";
import { inheritBehaviorInstances } from "./evolution/inheritance";

/**
 * Ce qui pousse sur un spore : la pareille de la plante qui l'a fait germer.
 * Même essence, même joueur, même orientation ; ses comportements se
 * transmettent comme à une naissance (budget d'héritage), et elle part avec
 * la vie et la reproductibilité de départ de son essence. Son origine est le
 * spore, pas celle de la plante qui l'a semée.
 */
export function sporeCloneSeed(
  state: MatchState,
  parent: Readonly<CellState>,
  x: number,
  y: number,
): CellSeed {
  const { essences, behaviors } = matchContent(state);
  return {
    x,
    y,
    essenceId: parent.essenceId,
    ...createInitialCellState(essences.get(parent.essenceId)),
    playerId: parent.playerId,
    teamId: parent.teamId,
    rotationDegrees: parent.rotationDegrees,
    behaviors: inheritBehaviorInstances(parent.behaviors, behaviors),
    origin: "spore",
  };
}
