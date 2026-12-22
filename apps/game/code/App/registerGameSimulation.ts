import {
  CARD_DEFINITIONS,
  DEFAULT_CARD_SEED_RANGE_VALUE,
} from "@/shared/cards/Card.catalog";
import { CARD_POWERS } from "@/shared/cards/CardPower";
import { createCustomCard } from "@/shared/cards/CustomCard";
import { seedRangeBehavior } from "@/shared/cards/SeedRange";
import { registerAttributesFeature } from "../Attributes/main";
import { registerCardsFeature } from "../Cards/main";
import { registerCoreFeature } from "../Core/main";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import type { GamePlatform } from "../Core/Runtime/Platform";
import { registerMapExtraction, registerMapFeature } from "../Map/main";
import { registerPlantsFeature } from "../Plants/main";
import { registerPlayerFeature } from "../Player/main";
import { registerSeasonFeature } from "../Season/main";
import { registerWeatherFeature } from "../Weather/main";
import type { GameConfig } from "./GameConfig";

/**
 * Racine de composition de la simulation : chaque feature installe ses
 * ressources et ses systèmes, puis l'ordonnanceur fixe l'ordre de la frame.
 *
 * Rien ici ne charge PixiJS : c'est ce que fait tourner un test, et ce que
 * fera tourner un serveur. `App/HeadlessSimulation.test.ts` le garantit.
 */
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
  registerPlayerFeature(runtime, {
    primary: config.player,
    balance: {
      staminaRecoveryPerSecond: config.gameData?.staminaRecoveryPerSecond,
    },
  });
  // Avant Map et Plants, qui lisent les attributs et lui remettent des effets.
  registerAttributesFeature(runtime);
  registerMapFeature(runtime, config.map);
  // Caméra, survol et extractions : la part cliente, sans Pixi.
  registerMapExtraction(runtime, config.map);
  const createdCards = (config.customCards ?? []).map(createCustomCard);
  registerPlantsFeature(runtime, {
    balance: {
      birthShapes: config.gameData?.birthShapes,
      growthCycles: config.gameData?.growthCycles,
    },
    // Tous les pouvoirs sont connus dès le lancement : une carte créée en
    // cours de partie peut donner n'importe lequel à ses cellules.
    contentBehaviors: [
      ...CARD_POWERS.map(({ behavior }) => behavior),
      // Portée de semis des cartes créées, même si aucune carte intégrée ne
      // la déclarait.
      seedRangeBehavior(DEFAULT_CARD_SEED_RANGE_VALUE),
      ...[...CARD_DEFINITIONS, ...createdCards].flatMap(
        ({ behaviors }) => behaviors ?? [],
      ),
    ],
  });
  registerCardsFeature(runtime, {
    definitions: CARD_DEFINITIONS,
    createdCards,
    initialHand: config.initialHand,
    rules: config.cardRules,
  });
}
