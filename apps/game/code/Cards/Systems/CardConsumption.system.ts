import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { MapCommandQueueResource } from "../../Map/main";
import { CardHandComponentType } from "../Components/CardHand.component";
import { PendingCardPlaysResource } from "../Resources/PendingCardPlays.resource";

/**
 * Retire de la main une carte à usage unique dès que sa pose est acceptée.
 * Une pose refusée (hors portée, stamina insuffisante) laisse la carte en
 * main.
 */
export class CardConsumptionSystem implements System {
  readonly name = "cards.consumption";
  readonly phase = SystemPhase.PreSimulation;
  readonly after = ["map.placement"] as const;
  readonly reads = [MapCommandQueueResource] as const;
  readonly writes = [PendingCardPlaysResource, CardHandComponentType] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const pending = world.resources.get(PendingCardPlaysResource);
    if (pending.length === 0) return;
    const queue = world.resources.get(MapCommandQueueResource);

    for (const play of pending.splice(0)) {
      const result = queue.getResult(play.commandId);
      if (!result) {
        // Pas encore traitée : on la revoit à la prochaine frame.
        pending.push(play);
        continue;
      }
      if (result.accepted) play.hand.remove(play.cardId);
    }
  }
}
