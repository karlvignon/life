import type { ActiveModifierRecord } from "@/shared/content/activeModifiers";
import { aggregateAttribute } from "@/shared/content/modifiers";
import { cellAt, type CellState } from "../board/board";
import type { MatchState } from "../types";
import { modifiersAt } from "./modifiers";

/** Cellule qui garde une case, et ce qu'elle apporte à cette garde. */
export interface Guardian {
  readonly cell: CellState;
  /** Valeur de `guard` que ses seuls modificateurs donnent à la case. */
  readonly weight: number;
}

/** Qui garde une cellule, et quelle part d'un coup lui est détournée. */
export interface Guard {
  /** Part détournée : `guard` de la case, gardiens retenus seulement. */
  readonly share: number;
  /** Dans l'ordre où ils ont posé leur garde. */
  readonly guardians: ReadonlyArray<Guardian>;
}

export const NO_GUARD: Guard = Object.freeze({
  share: 0,
  guardians: Object.freeze([]),
});

/**
 * Garde de la cellule : les modificateurs `guard` posés sur sa case, tenus
 * par leur auteur. Un auteur n'est retenu que s'il peut encore encaisser à
 * sa place :
 *
 * - il est toujours sur sa case, en vie (un modificateur peut lui survivre) ;
 * - il est de la même équipe : on ne garde pas l'adversaire ;
 * - ce n'est pas la cellule elle-même.
 *
 * Les autres modificateurs `guard` de la case ne comptent pas : ni dans la
 * part détournée, ni dans son partage.
 */
export function guardOf(state: MatchState, cell: Readonly<CellState>): Guard {
  const bySource = new Map<
    string,
    { cell: CellState; modifiers: ActiveModifierRecord[] }
  >();
  for (const modifier of modifiersAt(state.attributes, cell.x, cell.y)) {
    if (modifier.attribute !== "guard") continue;
    let held = bySource.get(modifier.sourceLifeId);
    if (!held) {
      const guardian = cellAt(state.board, modifier.sourceX, modifier.sourceY);
      if (
        !guardian ||
        guardian.lifeId !== modifier.sourceLifeId ||
        guardian.lifeId === cell.lifeId ||
        guardian.teamId !== cell.teamId ||
        guardian.life <= 0
      ) {
        continue;
      }
      held = { cell: guardian, modifiers: [] };
      bySource.set(modifier.sourceLifeId, held);
    }
    held.modifiers.push(modifier);
  }
  if (bySource.size === 0) return NO_GUARD;
  const held = [...bySource.values()];
  return {
    share: aggregateAttribute(
      "guard",
      0,
      held.flatMap(({ modifiers }) => modifiers),
    ),
    guardians: held.map(({ cell: guardian, modifiers }) => ({
      cell: guardian,
      weight: aggregateAttribute("guard", 0, modifiers),
    })),
  };
}
