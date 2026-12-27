import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { PickupsRenderer } from "../Rendering/Pickups.renderer";

/** Objets Three.js des loots et mémoire de ce qui est déjà affiché. */
export interface LootsView {
  readonly pickups: PickupsRenderer;
  renderedPickupsRevision: number;
}

export const LootsViewResource = defineResource<LootsView>("loots.view");
