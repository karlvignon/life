import type { CardHandComponent } from "@/client/code/Cards/Components/CardHand.component";
import type { PlayNoticeTimer } from "@/client/code/Cards/Utilities/PlayNotice";
import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { PlacementPreviewRenderer } from "../Rendering/PlacementPreview.renderer";
import type { CardsUi } from "../Types/CardsUi.type";

/** Ce que la vue des cartes publie et dessine, et ce qui est déjà affiché. */
export interface CardsView {
  readonly ui: CardsUi;
  readonly preview: PlacementPreviewRenderer;
  /** Main affichée : celle du joueur actif, à sa révision rendue. */
  renderedHand: CardHandComponent | null;
  renderedHandRevision: number;
  renderedSelectionRevision: number;
  renderedControlsRevision: number;
  /** Révision du créateur de carte déjà publiée. */
  renderedCreatorRevision: number;
  /** Dernier message sur une carte jouée, et le temps qu'il lui reste. */
  readonly playNotice: PlayNoticeTimer;
}

export const CardsViewResource = defineResource<CardsView>("cards.view");
