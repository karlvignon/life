import {
  clampAttribute,
  type StoredCellAttributeId,
} from "@/shared/content/attributes";
import { resolveDamage, splitDamage } from "@/shared/content/effects";
import { indexOf, touchCell, type CellState } from "../board/board";
import type { MatchState } from "../types";
import { currentAttribute } from "./current";
import { guardOf, NO_GUARD } from "./guard";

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
 * D'où vient un coup : d'une cellule (effet d'un comportement) ou du monde
 * (météo). Seul un coup porté par une cellule se détourne vers un gardien.
 */
export type HitOrigin = "cell" | "world";

/** Ce qu'un coup a retiré à une cellule. */
export interface DamageTaken {
  readonly cell: CellState;
  /** Dégâts retenus contre elle, 0 si sa part est absorbée. */
  readonly damage: number;
}

/**
 * Porte un coup à une cellule, en trois étapes :
 *
 * 1. détourner : la part gardée du coup (`guard` de sa case) passe à ceux
 *    qui la gardent (`guardOf`), au prorata de ce que chacun apporte ;
 * 2. atténuer : chaque part est réduite par la `damageResistance` de celle
 *    qui la reçoit ;
 * 3. appliquer : ce qu'il en reste est retiré à sa vie.
 *
 * Une part détournée ne l'est pas une seconde fois : deux gardiens voisins
 * ne se renvoient pas un coup.
 *
 * Retourne ce que chaque cellule a perdu : la cible d'abord, puis ses
 * gardiens. Aucune mort n'est décidée ici.
 */
export function applyHit(
  state: MatchState,
  cell: CellState,
  amount: number,
  origin: HitOrigin,
): ReadonlyArray<DamageTaken> {
  const guard = origin === "cell" ? guardOf(state, cell) : NO_GUARD;
  const { kept, redirected } = splitDamage(
    amount,
    guard.share,
    guard.guardians.map(({ weight }) => weight),
  );
  return [
    { cell, damage: applyDamage(state, cell, kept) },
    ...guard.guardians.map((guardian, rank) => ({
      cell: guardian.cell,
      damage: applyDamage(state, guardian.cell, redirected[rank]!),
    })),
  ];
}

/**
 * Inflige sa part d'un coup à une cellule : réduite par `damageResistance`,
 * puis retirée à `life`. Retourne les dégâts retenus contre elle, 0 si elle
 * est absorbée.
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
