/**
 * Équilibrage du joueur : toute valeur de stamina se change ici, ou par la
 * configuration de lancement.
 */
export const DEFAULT_MAXIMUM_STAMINA = 100;
/** Défaut du réglage de lobby `staminaRecoveryPerCycle`. */
export const DEFAULT_STAMINA_RECOVERY_PER_CYCLE = 10;

export interface PlayerBalanceConfig {
  staminaRecoveryPerCycle?: number;
}

export interface PlayerBalance {
  readonly staminaRecoveryPerCycle: number;
}

export function createPlayerBalance(
  config: PlayerBalanceConfig = {},
): Readonly<PlayerBalance> {
  const staminaRecoveryPerCycle =
    config.staminaRecoveryPerCycle ?? DEFAULT_STAMINA_RECOVERY_PER_CYCLE;
  if (
    !Number.isFinite(staminaRecoveryPerCycle) ||
    staminaRecoveryPerCycle < 0
  ) {
    throw new RangeError(
      "staminaRecoveryPerCycle must be a finite positive or zero number",
    );
  }
  return Object.freeze({ staminaRecoveryPerCycle });
}
