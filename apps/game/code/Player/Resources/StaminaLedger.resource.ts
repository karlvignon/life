import type { PlayerId } from "@/shared/contracts/Player";
import type { CommandBuffer } from "../../Core/ECS/CommandBuffer";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { World } from "../../Core/ECS/World";

/**
 * Seul chemin de dépense de la stamina. Une feature qui fait payer une action
 * déclare cette façade en écriture et ne touche jamais `StaminaComponentType`.
 *
 * Les deux méthodes reçoivent une donnée de commande : un coût invalide ou un
 * joueur inconnu est un refus, pas une exception.
 */
export interface StaminaLedger {
  /** Le joueur peut-il payer ce coût maintenant ? Ne modifie rien. */
  canSpend(world: World, playerId: PlayerId, cost: number): boolean;
  /**
   * Débite le coût s'il est payable. Le débit suit le sort du
   * `CommandBuffer` : il est remboursé si la phase échoue.
   */
  spend(
    world: World,
    commands: CommandBuffer,
    playerId: PlayerId,
    cost: number,
  ): boolean;
}

export const StaminaLedgerResource = defineResource<StaminaLedger>(
  "player.stamina-ledger",
);
