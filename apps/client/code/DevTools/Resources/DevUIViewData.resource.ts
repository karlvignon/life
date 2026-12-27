import { defineResource } from "../../Core/ECS/ComponentType";
import type { DevUIViewData } from "../Utilities/DevUIViewData";

/**
 * Vue immuable du panneau de debug, remplacée à chaque frame par
 * `dev-tools.ui-extraction` et lue par `dev-tools.ui-render`.
 */
export const DevUIViewDataResource = defineResource<DevUIViewData>(
  "dev-tools.ui-view-data",
);
