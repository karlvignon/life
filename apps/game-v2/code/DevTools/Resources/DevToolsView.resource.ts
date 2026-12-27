import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { DevToolsUi } from "../Types/DevToolsUi.type";

/** Ce que la vue du panneau de debug publie pour l'interface. */
export interface DevToolsView {
  readonly ui: DevToolsUi;
}

export const DevToolsViewResource =
  defineResource<DevToolsView>("dev-tools.view");
