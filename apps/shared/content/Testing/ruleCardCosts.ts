/**
 * Barème des tests de règles, à la place de `cards/CardCostTable.ts` : des
 * cellules presque gratuites, pour qu'une carte de plusieurs cellules se joue.
 * Voir `ruleCards.ts`.
 */
export const CARD_COST = Object.freeze({
  cells: Object.freeze({}) as Readonly<Record<string, number>>,
  otherCell: 5,
  assignedEssence: 20,
  power: 20,
  maximum: 100,
});
