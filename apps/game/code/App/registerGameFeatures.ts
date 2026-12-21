import { CARD_DEFINITIONS } from "@/shared/cards/Card.catalog";
import { CARD_POWERS } from "@/shared/cards/CardPower";
import { createCustomCard } from "@/shared/cards/CustomCard";
import {
  registerCardCreatorView,
  registerCardsFeature,
  registerCardsView,
} from "../Cards/main";
import { registerCoreFeature } from "../Core/main";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import type { GamePlatform } from "../Core/Runtime/Platform";
import { registerDevTools } from "../DevTools/main";
import { registerMapFeature, registerMapView } from "../Map/main";
import { registerPlantsFeature } from "../Plants/main";
import { registerPlayerFeature, registerPlayerHud } from "../Player/main";
import { registerSeasonFeature } from "../Season/main";
import { registerWeatherFeature, registerWeatherPanel } from "../Weather/main";
import type { GameConfig } from "./GameConfig";

/**
 * Racine de composition : chaque feature installe ses ressources et ses
 * systèmes, puis l'ordonnanceur fixe l'ordre de la frame. Aucune feature
 * n'en référence une autre ici.
 */
export function registerGameFeatures(
  runtime: GameRuntime,
  platform: GamePlatform,
  config: GameConfig = {},
): void {
  registerGameSimulation(runtime, platform, config);
  registerGamePresentation(runtime, config);
}

/** Simulation et entrées, sans aucun renderer : exécutable hors navigateur. */
export function registerGameSimulation(
  runtime: GameRuntime,
  platform: GamePlatform,
  config: GameConfig = {},
): void {
  registerCoreFeature(runtime, platform, {
    ...config,
    devSettings: {
      chunkRenderDebugEnabled:
        config.devOptions?.display.displayChunkRender ?? false,
      ...config.devSettings,
    },
  });
  registerSeasonFeature(runtime, config.season);
  registerWeatherFeature(runtime);
  registerPlayerFeature(runtime, { primary: config.player });
  registerMapFeature(runtime, config.map);
  const createdCards = (config.customCards ?? []).map(createCustomCard);
  registerPlantsFeature(runtime, {
    // Tous les pouvoirs sont connus dès le lancement : une carte créée en
    // cours de partie peut donner n'importe lequel à ses cellules.
    contentBehaviors: [
      ...CARD_POWERS.map(({ behavior }) => behavior),
      ...CARD_DEFINITIONS.flatMap(({ behaviors }) => behaviors ?? []),
    ],
  });
  registerCardsFeature(runtime, {
    definitions: CARD_DEFINITIONS,
    createdCards,
    initialHand: config.initialHand,
  });
}

/** Renderers PixiJS ; l'ordre d'appel fixe l'empilement des calques. */
export function registerGamePresentation(
  runtime: GameRuntime,
  config: GameConfig = {},
): void {
  registerMapView(runtime, config.map);
  registerWeatherPanel(runtime, config.weatherPanel);
  registerPlayerHud(runtime);
  registerCardsView(runtime);
  if (config.devOptions?.display.devUi) registerDevTools(runtime);
  // En dernier : la modale passe au-dessus de tous les autres panneaux.
  registerCardCreatorView(runtime);
}
