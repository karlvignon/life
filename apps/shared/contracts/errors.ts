/**
 * Motifs de refus d'une commande, transmis par l'événement `commandRejected`.
 * Le client reste connecté : sa demande avait la bonne forme, une règle du
 * jeu s'y oppose.
 */
export const ERROR_CODES = [
  // Toute commande
  "PLAYER_NOT_FOUND",
  /** Commande de réglage, hors d'un serveur de développement. */
  "NOT_ALLOWED",
  /** La partie a un vainqueur : plus rien ne s'y joue. */
  "MATCH_ENDED",

  // playCard
  "CARD_NOT_IN_HAND",
  "CARD_UNKNOWN",
  "NOT_ENOUGH_STAMINA",
  "PLACEMENT_EMPTY",
  "CELL_OUT_OF_BOUNDS",
  "CELL_DUPLICATED",
  /** Toutes les cases du motif portent déjà une cellule vivante. */
  "CELL_OCCUPIED",
  "OUT_OF_SEED_RANGE",
  /** La grille de la partie n'a pas cette orientation. */
  "ROTATION_INVALID",
  /** Une donnée de cellule sort des bornes de ses attributs. */
  "PLACEMENT_INVALID",
  /** Une carte behavior vise une case sans cellule vivante. */
  "TARGET_NO_CELL",
  /** La cellule visée est d'une famille que le pouvoir n'accepte pas. */
  "TARGET_WRONG_FAMILY",
  /** La cellule visée porte déjà ce pouvoir. */
  "TARGET_HAS_POWER",

  // createCard
  "CARD_NO_CELL",
  "CARD_CELL_OUTSIDE_GRID",
  "CARD_CELL_DUPLICATED",
  "CARD_FAMILY_NOT_ALLOWED",
  "CARD_ESSENCE_NOT_ALLOWED",
  "CARD_POWER_NOT_ALLOWED",
  "CARD_OVER_BUDGET",
  "CARD_ID_TAKEN",
  /** Le dessin a la bonne forme, mais aucune carte ne peut en être faite. */
  "CARD_INVALID",

  // discardCard
  /** Une carte avec laquelle le joueur est entré : elle ne se retire pas. */
  "CARD_LOCKED",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
