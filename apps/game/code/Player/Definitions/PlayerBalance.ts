/**
 * Équilibrage du joueur : toute valeur de stamina se change ici, ou par la
 * configuration de lancement.
 */
export const DEFAULT_MAXIMUM_STAMINA = 100;
export const DEFAULT_STAMINA_RECOVERY_PER_SECOND = 10;

export interface PlayerBalanceConfig {
  staminaRecoveryPerSecond?: number;
}

export interface PlayerBalance {
  readonly staminaRecoveryPerSecond: number;
}

export function createPlayerBalance(
  config: PlayerBalanceConfig = {},
): Readonly<PlayerBalance> {
  const staminaRecoveryPerSecond =
    config.staminaRecoveryPerSecond ?? DEFAULT_STAMINA_RECOVERY_PER_SECOND;
  if (
    !Number.isFinite(staminaRecoveryPerSecond) ||
    staminaRecoveryPerSecond < 0
  ) {
    throw new RangeError(
      "staminaRecoveryPerSecond must be a finite positive or zero number",
    );
  }
  return Object.freeze({ staminaRecoveryPerSecond });
}
