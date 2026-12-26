/**
 * Ce qui a fait naître une cellule. Elle le garde toute sa vie, quoi qu'il
 * lui arrive ensuite.
 *
 * - `card` : posée par un joueur, d'une carte ;
 * - `evolution` : née de la règle d'évolution de sa famille ;
 * - `effect` : née de l'effet d'une autre cellule (`spawn-essence`) ;
 * - `spore` : poussée sur un spore ;
 * - `fixture` : posée par la partie elle-même, à son lancement.
 */
export const CELL_ORIGINS = Object.freeze([
  "card",
  "evolution",
  "effect",
  "spore",
  "fixture",
] as const);

export type CellOrigin = (typeof CELL_ORIGINS)[number];
