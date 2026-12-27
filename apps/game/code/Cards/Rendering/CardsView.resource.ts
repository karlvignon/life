import type { Container } from "pixi.js";
import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { CardHandComponent } from "@/client/code/Cards/Components/CardHand.component";
import type { PlayNoticeTimer } from "@/client/code/Cards/Utilities/PlayNotice";
import type { CardSelectorRenderer } from "./CardSelector.renderer";
import type { PlacementPreviewRenderer } from "./PlacementPreview.renderer";

export interface CardsView {
  readonly layer: Container;
  readonly cardSelector: CardSelectorRenderer;
  readonly preview: PlacementPreviewRenderer;
  /** Main affichée : celle du joueur actif, à sa révision rendue. */
  renderedHand: CardHandComponent | null;
  renderedHandRevision: number;
  renderedSelectionRevision: number;
  renderedControlsRevision: number;
  renderedScreenRevision: number;
  /** Dernier message sur une carte jouée, et le temps qu'il lui reste. */
  readonly playNotice: PlayNoticeTimer;
}

export const CardsViewResource = defineResource<CardsView>("cards.view");
