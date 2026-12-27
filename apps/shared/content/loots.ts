import type { CardId } from "./cards/Card.type";
import type { CellOffset } from "./map/grid";

/**
 * Loots : ce qu'un joueur gagne sur la carte pendant la partie. Un pickup est
 * posé sur une case vide, à personne. Qui remplit sa condition le ramasse, et
 * reçoit un loot tiré de son propre LootPool, de la famille la plus présente
 * parmi les cellules qui l'ont ramassé.
 */

/**
 * Comment un pickup se ramasse :
 *
 * - `stepOn` : une cellule du joueur arrive sur sa case ;
 * - `surround` : toutes les voisines de sa case sont au même joueur. Une
 *   cellule qui arrive sur sa case avant cela le détruit.
 *
 * Le rang d'un type dans cette liste est ce qui voyage sur le réseau.
 */
export const PICKUP_KINDS = ["stepOn", "surround"] as const;
export type PickupKind = (typeof PICKUP_KINDS)[number];

/** Un gain possible : une carte à usage unique, ajoutée à la main. */
export interface Loot {
  readonly cardId: CardId;
}

/** Une capacité qu'un loot peut avoir, et son poids dans le tirage. */
export interface CapacityOdds {
  readonly capacity: number;
  readonly weight: number;
}

/**
 * Capacité d'une carte behavior gagnée sur la carte : chances sur la somme
 * des poids. C'est le seul endroit où les changer.
 */
export const LOOT_CAPACITY_ODDS: ReadonlyArray<CapacityOdds> = Object.freeze([
  Object.freeze({ capacity: 1, weight: 90 }),
  Object.freeze({ capacity: 2, weight: 9 }),
  Object.freeze({ capacity: 3, weight: 1 }),
]);

/** La plus grande capacité du jeu : celle du loot le plus rare. */
export const MAXIMUM_CARD_CAPACITY = Math.max(
  ...LOOT_CAPACITY_ODDS.map(({ capacity }) => capacity),
);

/** Pickups posés au lancement, par type. */
export const STARTING_PICKUPS: Readonly<Record<PickupKind, number>> =
  Object.freeze({ stepOn: 3, surround: 3 });

/** Cycles entre deux réapparitions, d'un pickup chacune. */
export const PICKUP_RESPAWN_CYCLES = 30;

/** Pickups sur la carte au-delà desquels il n'en réapparaît plus. */
export const MAXIMUM_PICKUPS = 8;

/** Un pickup et sa case. */
export interface PickupSite extends Readonly<CellOffset> {
  readonly kind: PickupKind;
}

/** Les pickups d'une partie, décidés à son lancement. Donnée seule. */
export interface PickupLayout {
  readonly sites: ReadonlyArray<PickupSite>;
  /**
   * Graine des tirages de la partie (loots, réapparitions). Le moteur ne
   * tire aucun aléa : il les déduit de ce nombre.
   */
  readonly seed: number;
}
