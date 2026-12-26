/**
 * Barème unique du coût en stamina d'une carte. Aucune carte ne déclare son
 * coût : il est toujours calculé depuis son contenu avec ces valeurs.
 */
export const CARD_COST = Object.freeze({
  /** Chaque cellule posée sur le motif, au prix de sa famille. */
  cells: Object.freeze({
    mushroom: 40,
    flora: 50,
    tree: 70,
  }) as Readonly<Record<string, number>>,
  /** Chaque cellule d'une famille sans prix propre (fixtures, automates). */
  otherCell: 5,
  /** Chaque essence assignée à la carte, en plus des essences de famille. */
  assignedEssence: 20,
  /** Chaque pouvoir de carte (voir CARD_POWER_BEHAVIOR_KINDS). */
  power: 20,
  /** Coût au-delà duquel une carte est refusée. */
  maximum: 100,
});
