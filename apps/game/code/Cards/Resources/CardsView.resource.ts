import type { Container } from "pixi.js";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { CardSelectorRenderer } from "../Rendering/CardSelector.renderer";
import type { EssenceSelectorRenderer } from "../Rendering/EssenceSelector.renderer";
import type { PlaceablePreviewRenderer } from "../Rendering/PlaceablePreview.renderer";

export interface CardsView {
  readonly layer: Container;
  readonly cardSelector: CardSelectorRenderer;
  readonly essenceSelector: EssenceSelectorRenderer;
  readonly preview: PlaceablePreviewRenderer;
  renderedSelectionRevision: number;
  renderedBirthShapeRevision: number;
  renderedControlsRevision: number;
  renderedScreenRevision: number;
}

export const CardsViewResource = defineResource<CardsView>("cards.view");
