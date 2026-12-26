import type { PlayerState } from "./player";

/** La réserve du joueur couvre-t-elle ce coût ? */
export function canAfford(
  player: Readonly<PlayerState>,
  cost: number,
): boolean {
  // Un coût invalide est un refus, comme un coût trop élevé.
  return Number.isFinite(cost) && cost >= 0 && player.stamina >= cost;
}

/** Débite un coût que `canAfford` a accepté. */
export function spendStamina(player: PlayerState, cost: number): void {
  assertAmount(cost);
  player.stamina -= cost;
}

/** Rend de la stamina, sans dépasser le maximum du joueur. */
export function recoverStamina(player: PlayerState, amount: number): void {
  assertAmount(amount);
  player.stamina = Math.min(player.maximumStamina, player.stamina + amount);
}

/** Un montant de stamina est un nombre fini, jamais négatif. */
function assertAmount(amount: number): void {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError("Stamina amount must be a non-negative finite number");
  }
}
