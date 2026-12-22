import type { StaminaComponent } from "../../Core/Contracts/Player.contract";
import { DEFAULT_MAXIMUM_STAMINA } from "../Definitions/PlayerBalance";
import type { PlayerConfig } from "../Types/PlayerUi.type";

/** Valide une configuration et produit le composant de stamina initial. */
export function createStamina(config: PlayerConfig = {}): StaminaComponent {
  const maximum = config.maximumStamina ?? DEFAULT_MAXIMUM_STAMINA;
  if (!Number.isFinite(maximum) || maximum <= 0) {
    throw new RangeError("maximumStamina must be a finite positive number");
  }

  const initial = config.initialStamina ?? maximum;
  if (!Number.isFinite(initial) || initial < 0) {
    throw new RangeError(
      "initialStamina must be a finite positive or zero number",
    );
  }

  return { current: Math.min(initial, maximum), maximum };
}

/** Règle pure : la réserve couvre-t-elle ce coût ? */
export function canAfford(
  stamina: Readonly<StaminaComponent>,
  cost: number,
): boolean {
  validateAmount(cost, "stamina cost");
  return stamina.current >= cost;
}

export function recoverStamina(
  stamina: StaminaComponent,
  amount: number,
): void {
  validateAmount(amount, "stamina recovery");
  stamina.current = Math.min(stamina.maximum, stamina.current + amount);
}

function validateAmount(amount: number, label: string): void {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError(`${label} must be a finite positive or zero number`);
  }
}
