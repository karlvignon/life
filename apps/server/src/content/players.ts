/** Contrats joueur stables partagés entre les features. */
export type PlayerId = string;

export interface StaminaConsumer {
  canSpendStamina(cost: number): boolean;
  trySpendStamina(cost: number): boolean;
}

export interface PlacementActor extends StaminaConsumer {
  getPlayerId(): PlayerId;
}
