import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { layoutUiLayer } from "../../Core/Rendering/UiLayer";
import { ScreenSizeResource } from "../../Core/Runtime/RuntimeResources";
import { presentCardCreator } from "../Rendering/utils/presentCardCreator.dto";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import { CardCreatorResource } from "../Resources/CardCreator.resource";
import { CardCreatorViewResource } from "../Resources/CardCreatorView.resource";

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
