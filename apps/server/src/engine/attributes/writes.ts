import {
  clampAttribute,
  type StoredCellAttributeId,
} from "../../content/attributes";
import { resolveDamage } from "../../content/effects";
import { indexOf, touchCell, type CellState } from "../board/board";
import type { MatchState } from "../types";
import { currentAttribute } from "./current";

/**
 * Seul chemin d'écriture des attributs de cellule : aucun autre fichier du
 * moteur n'affecte `life`, `maximumLife` ou `reproductionPoints` (règle
 * ESLint). Une règle de jeu passe par un effet (`effects.ts`).
 *
 * Invariants tenus ici :
 *
 * - une base reste dans les bornes de son attribut ;
 * - `life` ne dépasse jamais `maximumLife` courant, modificateurs appliqués.
 *
 * Ces fonctions ne décident d'aucune mort : elles retournent ce qui a été
 * appliqué, et notent la cellule qu'un invariant laisse sans vie.
 */

/**
 * Inflige un coup : réduit par `damageResistance`, puis retiré à `life`.
 * Retourne les dégâts retenus contre la cellule, 0 s'il est absorbé.
 */
export function applyDamage(
  state: MatchState,
  cell: CellState,
  amount: number,
): number {
  const damage = resolveDamage(
    amount,
    currentAttribute(state, cell, "damageResistance"),
  );
  if (damage === 0) return 0;
  writeLife(state, cell, cell.life - damage);
  return damage;
}

/**
 * Rend de la vie sans dépasser `maximumLife` courant. Retourne le soin
 * réellement reçu.
 */
export function applyHeal(
  state: MatchState,
  cell: CellState,
  amount: number,
): number {
  return writeLife(state, cell, cell.life + Math.max(0, amount));
}

/**
 * Ajoute `value` à la base d'un attribut stocké, dans ses bornes. Retourne
 * ce qui a réellement été ajouté.
 */
export function addToBase(
  state: MatchState,
  cell: CellState,
  attribute: StoredCellAttributeId,
  value: number,
): number {
  switch (attribute) {
    case "life":
      return writeLife(state, cell, cell.life + value);
    case "maximumLife": {
      const next = clampAttribute(attribute, cell.maximumLife + value);
      const delta = next - cell.maximumLife;
      if (delta === 0) return 0;
      cell.maximumLife = next;
      touchCell(state.board, cell);
      settleCell(state, cell);
      return delta;
    }
    case "reproductionPoints": {
      const next = clampAttribute(attribute, cell.reproductionPoints + value);
      const delta = next - cell.reproductionPoints;
      if (delta === 0) return 0;
      cell.reproductionPoints = next;
      touchCell(state.board, cell);
      return delta;
    }
  }
}

/**
 * Rétablit `life ≤ maximumLife` après un changement de la vie maximale
 * courante (modificateur posé, tombé ou devenu actif). Retourne la vie
 * retirée.
 */
export function settleCell(state: MatchState, cell: CellState): number {
  const removed = Math.max(0, -writeLife(state, cell, cell.life));
  // Vie rabotée jusqu'à zéro : aucun coup ne l'a signalée, on la note.
  if (removed > 0 && cell.life <= 0) {
    state.attributes.depleted.set(
      cell.lifeId,
      indexOf(state.board, cell.x, cell.y),
    );
  }
  return removed;
}

/** Écrit `life` dans ses bornes et retourne la variation réelle. */
function writeLife(state: MatchState, cell: CellState, next: number): number {
  const bounded = clampAttribute(
    "life",
    Math.min(next, currentAttribute(state, cell, "maximumLife")),
  );
  const delta = bounded - cell.life;
  if (delta !== 0) {
    cell.life = bounded;
    touchCell(state.board, cell);
  }
  return delta;
}
