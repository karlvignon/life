import type { Container } from "pixi.js";
import { registerCardCreatorView, registerCardsView } from "../Cards/view";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { registerCoreView } from "../Core/view";
import { registerDevTools } from "../DevTools/view";
import { registerMapView } from "../Map/view";
import { registerObjectivesHud } from "../Objectives/view";
import { registerPlayerHud } from "../Player/view";
import { registerWeatherPanel } from "../Weather/view";
import type { GameConfig } from "@/client/code/App/GameConfig";

/**
 * Racine de composition de l'affichage, à appeler après
 * `registerClient`. L'ordre d'appel fixe l'empilement des calques.
 */
export function registerGamePresentation(
  runtime: GameRuntime,
  stage: Container,
  config: GameConfig = {},
): void {
  registerCoreView(runtime, stage);
  registerMapView(runtime, config.map);
  registerWeatherPanel(runtime, config.weatherPanel);
  registerPlayerHud(runtime);
  registerCardsView(runtime);
  // Après la main : le bandeau de fin de partie passe au-dessus d'elle.
  registerObjectivesHud(runtime);
  if (config.devOptions?.display.devUi) registerDevTools(runtime);
  // En dernier : la modale passe au-dessus de tous les autres panneaux.
  registerCardCreatorView(runtime);
}
