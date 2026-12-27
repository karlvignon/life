import type { PerspectiveCamera, Scene } from "three";
import { defineResource } from "@/client/code/Core/ECS/ComponentType";

/**
 * Ce que les vues des features attendent de la scène : y poser leurs objets,
 * placer la caméra, centrer l'éclairage. `ThreeStage` y répond avec un
 * renderer WebGL ; un test en fournit une sans carte graphique.
 */
export interface Stage {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /**
   * Centre l'éclairage sur un point du sol : les ombres ne sont calculées
   * que dans un rayon `radius` autour de lui, et la brume commence au-delà
   * de `viewDistance`, la distance d'où la caméra le regarde.
   */
  lightAround(
    x: number,
    z: number,
    radius: number,
    viewDistance?: number,
  ): void;
}

/** La scène Three.js de la partie, installée par la vue de Core. */
export const StageResource = defineResource<Stage>("runtime.stage");
