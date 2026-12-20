import { StaminaComponentType } from "../../Core/Contracts/Player.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  DeltaTimeResource,
  GameBalanceResource,
} from "../../Core/Runtime/RuntimeResources";
import { recoverStamina } from "../Utilities/Stamina";

/** Régénère la stamina de chaque joueur au fil du temps réel. */
export class StaminaRecoverySystem implements System {
  readonly name = "player.stamina-recovery";
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = -50;
  readonly reads = [DeltaTimeResource, GameBalanceResource] as const;
  readonly writes = [StaminaComponentType] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const seconds = world.resources.get(DeltaTimeResource).milliseconds / 1_000;
    const amount =
      world.resources.get(GameBalanceResource).staminaRecoveryPerSecond *
      seconds;
    if (amount <= 0) return;
    for (const [, stamina] of world.query(StaminaComponentType)) {
      recoverStamina(stamina, amount);
    }
  }
}
