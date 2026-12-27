import { defineResource } from "../../Core/ECS/ComponentType";

/**
 * Panneaux de debug, ouverts ou repliés sous leur en-tête, et ce que le joueur
 * y a choisi. État d'affichage local
 * au client, écrit par `dev-tools.ui-input` ; l'animation du pliage, elle,
 * n'appartient qu'au rendu.
 */
export interface DevUIPanelState {
  open: boolean;
  /** La liste des behaviors, un panneau à part. */
  behaviorsOpen: boolean;
  /** Capacité des cartes behavior que le panneau donne. */
  behaviorCapacity: number;
}

/** Ouverts au lancement ; un clic sur un en-tête replie son panneau. */
export function createDevUIPanelState(): DevUIPanelState {
  return { open: true, behaviorsOpen: true, behaviorCapacity: 1 };
}

export const DevUIPanelStateResource = defineResource<DevUIPanelState>(
  "dev-tools.ui-panel-state",
);
