import type { Container } from "pixi.js";
import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { CardCreatorRenderer } from "./CardCreator.renderer";

export interface CardCreatorView {
  readonly layer: Container;
  readonly modal: CardCreatorRenderer;
  renderedRevision: number;
  renderedScreenRevision: number;
}

export const CardCreatorViewResource =
  defineResource<CardCreatorView>("cards.creator-view");
