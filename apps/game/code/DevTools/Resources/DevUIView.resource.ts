import type { Container } from "pixi.js";
import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { DevUIRenderer } from "../Rendering/DevUI.renderer";

export interface DevUIView {
  readonly layer: Container;
  readonly panel: DevUIRenderer;
}

export const DevUIViewResource = defineResource<DevUIView>("dev-tools.ui-view");
