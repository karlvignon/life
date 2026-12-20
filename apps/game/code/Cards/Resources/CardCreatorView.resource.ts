import type { Container } from "pixi.js";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { CardCreatorRenderer } from "../Rendering/CardCreator.renderer";

export interface CardCreatorView {
  readonly layer: Container;
  readonly modal: CardCreatorRenderer;
  renderedRevision: number;
  renderedScreenRevision: number;
}

export const CardCreatorViewResource =
  defineResource<CardCreatorView>("cards.creator-view");
