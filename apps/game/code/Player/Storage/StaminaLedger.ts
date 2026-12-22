import type { PlayerId } from "@/shared/contracts/Player";
import {
  PlayerIndexResource,
  type StaminaComponent,
  StaminaComponentType,
} from "../../Core/Contracts/Player.contract";
import type { World } from "../../Core/ECS/World";
import type { StaminaLedger } from "../Resources/StaminaLedger.resource";
import { canAfford } from "../Utilities/Stamina";

function staminaOf(
  world: World,
  playerId: PlayerId,
): StaminaComponent | undefined {
  const entity = world.resources.get(PlayerIndexResource).get(playerId);
  return entity === undefined
    ? undefined
    : world.getComponent(entity, StaminaComponentType);
}

function isValidCost(cost: number): boolean {
  return Number.isFinite(cost) && cost >= 0;
}

export const STAMINA_LEDGER: StaminaLedger = Object.freeze<StaminaLedger>({
  canSpend(world, playerId, cost): boolean {
    if (!isValidCost(cost)) return false;
    const stamina = staminaOf(world, playerId);
    return stamina !== undefined && canAfford(stamina, cost);
  },

  spend(world, commands, playerId, cost): boolean {
    if (!isValidCost(cost)) return false;
    const stamina = staminaOf(world, playerId);
    if (stamina === undefined || !canAfford(stamina, cost)) return false;
    if (cost === 0) return true;
    commands.stageResourceMutation(
      () => {
        stamina.current -= cost;
      },
      // Remboursement si la phase échoue, sans dépasser le maximum.
      () => {
        stamina.current = Math.min(stamina.maximum, stamina.current + cost);
      },
    );
    return true;
  },
});
