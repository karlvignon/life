import { StaminaComponentType } from "../../Core/Contracts/Player.contract";
import { PreSimulationStage } from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { DeltaTimeResource } from "../../Core/Runtime/RuntimeResources";
import { PlayerBalanceResource } from "../Resources/PlayerBalance.resource";
import { recoverStamina } from "../Utilities/Stamina";

/** Régénère la stamina de chaque joueur au fil du temps réel. */
export class StaminaRecoverySystem implements System {
  readonly name = "player.stamina-recovery";
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = PreSimulationStage.Upkeep;
  readonly reads = [DeltaTimeResource, PlayerBalanceResource] as const;
  readonly writes = [StaminaComponentType] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const seconds = world.resources.get(DeltaTimeResource).milliseconds / 1_000;
    const amount =
      world.resources.get(PlayerBalanceResource).staminaRecoveryPerSecond *
      seconds;
    if (amount <= 0) return;
    for (const [, stamina] of world.query(StaminaComponentType)) {
      recoverStamina(stamina, amount);
    }
  }
}
