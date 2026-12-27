import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { ObjectivesUi } from "../Types/ObjectivesUi.type";

/** Ce que la vue des objectifs publie pour l'interface. */
export interface ObjectivesView {
  readonly ui: ObjectivesUi;
}

export const ObjectivesViewResource =
  defineResource<ObjectivesView>("objectives.view");
