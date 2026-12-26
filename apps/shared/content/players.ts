/** Contrats joueur stables partagés entre les features. */
export type PlayerId = string;

/**
 * Propriétaire d'une cellule qui n'est à aucun joueur (un sacred-tree avant
 * sa capture). Ce n'est pas un joueur de la partie : aucun compte ne porte
 * cet identifiant.
 */
export const NEUTRAL_PLAYER_ID: PlayerId = "@neutral";

/**
 * Rang qui désigne `NEUTRAL_PLAYER_ID` dans le Schema, où une cellule cite
 * son joueur par son rang d'entrée : au-delà de tout effectif possible.
 */
export const NEUTRAL_OWNER_RANK = 255;

export interface StaminaConsumer {
  canSpendStamina(cost: number): boolean;
  trySpendStamina(cost: number): boolean;
}

export interface PlacementActor extends StaminaConsumer {
  getPlayerId(): PlayerId;
}
