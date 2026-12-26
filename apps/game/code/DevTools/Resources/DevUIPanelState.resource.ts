import { defineResource } from "../../Core/ECS/ComponentType";

/**
 * Panneau de debug ouvert ou replié sous son en-tête. État d'affichage local
 * au client, écrit par `dev-tools.ui-input` ; l'animation du pliage, elle,
 * n'appartient qu'au rendu.
 */
export interface DevUIPanelState {
  open: boolean;
}

export const DevUIPanelStateResource = defineResource<DevUIPanelState>(
  "dev-tools.ui-panel-state",
);
