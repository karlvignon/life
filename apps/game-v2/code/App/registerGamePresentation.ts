import type { GameConfig } from "@/client/code/App/GameConfig";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import type { HitTarget } from "@/client/code/Core/Runtime/Platform";
import { registerCardsView } from "../Cards/view";
import { registerCoreView, type Stage } from "../Core/view";
import { registerDevToolsView } from "../DevTools/view";
import { registerLootsView } from "../Loots/view";
import { registerMapView, type BehaviorIconMarkup } from "../Map/view";
import { registerObjectivesView } from "../Objectives/view";
import { registerPlayerView } from "../Player/view";
import { registerWeatherView } from "../Weather/view";
import type { GameUi } from "./Types/GameUi.type";

/**
 * Racine de composition de l'affichage, à appeler après `registerClient`.
 * Chaque vue de feature inscrit ses systèmes de rendu : ils écrivent la
 * scène Three.js et publient les modèles de vue que lit l'interface. Rend
 * ce que cette interface lit et peut demander.
 */
export function registerGamePresentation(
  runtime: GameRuntime,
  stage: Stage,
  ui: HitTarget,
  config: GameConfig = {},
  behaviorIcons?: BehaviorIconMarkup,
): GameUi {
  registerCoreView(runtime, stage, ui);
  const game = {
    map: registerMapView(runtime, behaviorIcons),
    weather: registerWeatherView(runtime),
    player: registerPlayerView(runtime),
    cards: registerCardsView(runtime),
    objectives: registerObjectivesView(runtime),
  };
  registerLootsView(runtime);
  // En dernier : le panneau de debug montre l'état des autres features.
  const devTools = config.devOptions?.display.devUi
    ? registerDevToolsView(runtime)
    : null;
  return { ...game, devTools };
}
