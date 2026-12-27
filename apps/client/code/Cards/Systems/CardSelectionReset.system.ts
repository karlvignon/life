import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { MapFacts } from "../../Map/main";
import { CardSelectionResource } from "../Resources/CardSelection.resource";

/** Une carte vidée ne garde ni carte sélectionnée ni aperçu de pose. */
export class CardSelectionResetSystem implements System {
  readonly name = "cards.selection-reset";
  readonly phase = SystemPhase.PostSimulation;
  readonly reads = [MapFacts.resource] as const;
  readonly writes = [CardSelectionResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    if (MapFacts.of(world).read("map:cleared").length === 0) return;
    world.resources.get(CardSelectionResource).clearSelectedCard();
  }
}
