import { CardCatalogResource } from "@/client/code/Cards/Resources/CardCatalog.resource";
import { CardCreatorResource } from "@/client/code/Cards/Resources/CardCreator.resource";
import { presentCardCreator } from "@/client/code/Cards/Utilities/presentCardCreator";
import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { CardsViewResource } from "../Resources/CardsView.resource";

/** Publie le créateur de carte tant qu'il est ouvert, à chaque changement. */
export class CardCreatorRenderSystem implements System {
  readonly name = "cards.creator-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [CardCreatorResource, CardCatalogResource] as const;
  readonly writes = [CardsViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(CardsViewResource);
    const creator = world.resources.get(CardCreatorResource);
    if (view.renderedCreatorRevision === creator.revision) return;
    view.renderedCreatorRevision = creator.revision;
    view.ui.creator.set(
      creator.isOpen
        ? presentCardCreator(creator, world.resources.get(CardCatalogResource))
        : null,
    );
  }
}
