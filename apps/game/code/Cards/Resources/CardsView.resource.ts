import type { Container } from "pixi.js";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { CardHand } from "../Model/CardHand";
import type { CardSelectorRenderer } from "../Rendering/CardSelector.renderer";
import type { PlaceablePreviewRenderer } from "../Rendering/PlaceablePreview.renderer";

export interface CardsView {
  readonly layer: Container;
  readonly cardSelector: CardSelectorRenderer;
  readonly preview: PlaceablePreviewRenderer;
  /** Main affichée : celle du joueur actif, à sa révision rendue. */
  renderedHand: CardHand | null;
  renderedHandRevision: number;
  renderedSelectionRevision: number;
  renderedBirthShapeRevision: number;
  renderedControlsRevision: number;
  renderedScreenRevision: number;
}

export const CardsViewResource = defineResource<CardsView>("cards.view");
