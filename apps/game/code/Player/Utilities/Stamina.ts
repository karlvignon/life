import type { StaminaComponent } from "../../Core/Contracts/Player.contract";
import { DEFAULT_MAXIMUM_STAMINA } from "@/server/src/content/playerBalance";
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
