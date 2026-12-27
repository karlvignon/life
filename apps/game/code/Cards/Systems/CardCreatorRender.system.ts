import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { layoutUiLayer } from "../../Core/view";
import { ScreenSizeResource } from "@/client/code/Core/Runtime/ClientResources";
import { presentCardCreator } from "@/client/code/Cards/Utilities/presentCardCreator";
import { CardCatalogResource } from "@/client/code/Cards/Resources/CardCatalog.resource";
import { CardCreatorResource } from "@/client/code/Cards/Resources/CardCreator.resource";
import { CardCreatorViewResource } from "../Rendering/CardCreatorView.resource";

/** Affiche la modale du créateur de carte et la tient à jour. */
export class CardCreatorRenderSystem implements System {
  readonly name = "cards.creator-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [
    CardCreatorResource,
    CardCatalogResource,
    ScreenSizeResource,
  ] as const;
  readonly writes = [CardCreatorViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(CardCreatorViewResource);
    const creator = world.resources.get(CardCreatorResource);
    const screen = world.resources.get(ScreenSizeResource);

    if (view.renderedRevision !== creator.revision) {
      view.modal.visible = creator.isOpen;
      if (creator.isOpen) {
        view.modal.sync(
          presentCardCreator(creator, world.resources.get(CardCatalogResource)),
        );
      }
      view.renderedRevision = creator.revision;
    }

    if (view.renderedScreenRevision !== screen.revision) {
      layoutUiLayer(view.layer, screen);
      view.modal.layoutWithinParent(screen);
      view.renderedScreenRevision = screen.revision;
    }
  }
}
