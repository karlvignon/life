import type { Container } from "pixi.js";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { CardHandComponent } from "../Components/CardHand.component";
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
  /** Temps d'affichage restant du dernier refus de pose ; 0 : masqué. */
  playNoticeRemainingMs: number;
}

export const CardsViewResource = defineResource<CardsView>("cards.view");
