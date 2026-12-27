import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import {
  isCellBehaviorDefinition,
  type BehaviorInstance,
  type CapturableBehaviorDefinition,
} from "@/shared/content/behaviors";
import type { BehaviorCatalog } from "@/shared/content/catalogs/BehaviorCatalog";
import { refreshCell } from "../attributes/effects";
import { touchCell, type CellState } from "../board/board";
import { captorOf, captureStep } from "../capture/capture";
import { matchContent } from "../content";
import type { PlayerState } from "../player/player";
import type { MatchState } from "../types";

/**
 * Fait avancer les captures, une fois par cycle : chaque cellule qui porte
 * un comportement `cell.capturable` regarde qui remplit sa condition.
 *
 * Capturée, la cellule passe au joueur et à son équipe, et porte désormais
 * ce que la capture active (`grants`) : sa portée de semis, ses points. Un
 * autre joueur peut la reprendre de la même façon ; elle garde alors ces
 * comportements, au service de son nouveau propriétaire.
 *
 * Tourne après la règle de mort : l'encerclement se juge sur les cellules
 * qui ont survécu au cycle.
 */
export function captureSystem(state: MatchState): void {
  if (!state.clock.cycleOpened) return;
  const { board } = state;
  const { behaviors } = matchContent(state);

  for (const cell of board.cells.values()) {
    for (const instance of cell.behaviors) {
      const definition = behaviors.find(instance.behaviorId);
      if (definition?.kind !== "cell.capturable") continue;

      const step = captureStep(
        cell.playerId,
        captorOf(board, cell, definition.condition),
        instance.state,
        definition.condition,
      );
      const captor =
        step.type === "captured" ? state.players.get(step.playerId) : undefined;
      if (captor) {
        capture(state, cell, captor, definition, behaviors);
      } else {
        setProgress(
          state,
          cell,
          instance,
          step.type === "progress"
            ? {
                kind: "capture-progress",
                playerId: step.playerId,
                cycles: step.cycles,
              }
            : undefined,
        );
      }
      // Une cellule ne se capture que d'une façon : son premier comportement.
      break;
    }
  }
}

/** La cellule passe au joueur, et porte ce que sa capture active. */
function capture(
  state: MatchState,
  cell: CellState,
  captor: Readonly<PlayerState>,
  definition: Readonly<CapturableBehaviorDefinition>,
  catalog: BehaviorCatalog,
): void {
  const carried = new Set(cell.behaviors.map(({ behaviorId }) => behaviorId));
  const granted = definition.grants.flatMap((behaviorId) => {
    const target = catalog.find(behaviorId);
    return target && isCellBehaviorDefinition(target) && !carried.has(target.id)
      ? [toBehaviorInstance(target)]
      : [];
  });
  cell.playerId = captor.id;
  cell.teamId = captor.teamId;
  cell.behaviors = [
    // La capture est faite : sa progression repart de rien.
    ...cell.behaviors.map((instance) =>
      instance.behaviorId === definition.id ? withState(instance) : instance,
    ),
    ...granted,
  ];
  touchCell(state.board, cell);
  // Ce qu'elle vient de recevoir peut porter des modificateurs innés.
  refreshCell(state, cell);
}

/** Note où en est la capture ; sans effet si rien n'a changé. */
function setProgress(
  state: MatchState,
  cell: CellState,
  instance: Readonly<BehaviorInstance>,
  progress: BehaviorInstance["state"],
): void {
  const current = instance.state;
  if (
    current?.kind === progress?.kind &&
    (current?.kind !== "capture-progress" ||
      (progress?.kind === "capture-progress" &&
        current.playerId === progress.playerId &&
        current.cycles === progress.cycles))
  ) {
    return;
  }
  // La liste se remplace, jamais ne se modifie.
  cell.behaviors = cell.behaviors.map((carried) =>
    carried === instance ? withState(instance, progress) : carried,
  );
  touchCell(state.board, cell);
}

function withState(
  instance: Readonly<BehaviorInstance>,
  state?: BehaviorInstance["state"],
): Readonly<BehaviorInstance> {
  const { behaviorId, inheritanceRemaining } = instance;
  return state
    ? { behaviorId, inheritanceRemaining, state }
    : { behaviorId, inheritanceRemaining };
}
