import { currentAttribute } from "../attributes/current";
import { applyEffect } from "../attributes/effects";
import { indexOf } from "../board/board";
import { matchContent } from "../content";
import { weatherLifeDelta } from "../plants/weatherEffects";
import type { MatchState } from "../types";

/**
 * Applique les répercussions de la météo une fois par cycle, nouveau-nés du
 * cycle compris.
 *
 * Ce système ne décide que du montant : une perte de vie est un effet
 * `damage`, un gain un effet `heal`. Une cellule laissée sans vie est
 * condamnée : la règle de mort du même pas la fait mourir.
 */
export function weatherEffectsSystem(state: MatchState): void {
  if (!state.clock.cycleOpened) return;
  const { board, plants } = state;
  const { essences, behaviors } = matchContent(state);
  const cycle = state.clock.cycle;

  for (const cell of board.cells.values()) {
    const index = indexOf(board, cell.x, cell.y);
    // Une cellule déjà condamnée par l'évolution ne subit plus la météo.
    if (plants.condemned.has(index)) continue;
    const { weatherBehaviorIds } = essences.get(cell.essenceId);
    if (weatherBehaviorIds.length === 0) continue;
    // Météo vue par la cellule : modificateurs de sa case appliqués.
    const localWeather = {
      degrees: currentAttribute(state, cell, "degrees"),
      windStrength: currentAttribute(state, cell, "windStrength"),
    };
    let lifeDelta = 0;
    for (const id of weatherBehaviorIds) {
      lifeDelta += weatherLifeDelta(behaviors.get(id), localWeather, cycle);
    }
    if (lifeDelta === 0) continue;
    // Une perte de vie est un coup : la résistance de la cellule s'y
    // applique. Un gain ne dépasse pas sa vie maximale.
    const outcome = applyEffect(
      state,
      lifeDelta < 0
        ? { type: "damage", amount: -lifeDelta }
        : { type: "heal", amount: lifeDelta },
      { x: cell.x, y: cell.y, cell },
    );
    if (outcome.applied && outcome.lethal) plants.condemned.add(index);
  }
}
