import {
  CARD_DEFINITIONS,
  DEFAULT_CARD_SEED_RANGE_VALUE,
} from "@/server/src/content/cards/Card.catalog";
import { CARD_POWERS } from "@/server/src/content/cards/CardPower";
import { createCustomCard } from "@/server/src/content/cards/CustomCard";
import { seedRangeBehavior } from "@/server/src/content/cards/SeedRange";
import { installAttributeState } from "../Attributes/main";
import { installCardsState } from "../Cards/main";
import { installCoreState } from "../Core/main";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  DEFAULT_GRID_HEIGHT,
  DEFAULT_GRID_WIDTH,
  installMapState,
} from "../Map/main";
import { installObjectivesState } from "../Objectives/main";
import { installPlantsState } from "../Plants/main";
import { installPlayerState } from "../Player/main";
import { registerSeasonFeature } from "../Season/main";
import { installWeatherState } from "../Weather/main";
import type { GameRulesConfig } from "./GameRules";

/**
 * Monte le monde d'une partie à partir de ses règles : l'état que la
 * réplication remplira, avant que `registerClient` y ajoute les systèmes du
 * client. Deux mondes montés avec les mêmes règles ont le même effectif, la
 * même grille et le même catalogue.
 */
export function installGameState(
  runtime: GameRuntime,
  rules: GameRulesConfig = {},
): void {
  installCoreState(runtime, { simulation: rules.simulation });
  registerSeasonFeature(runtime, rules.season);
  installWeatherState(runtime);
  installPlayerState(runtime, {
    shape: rules.roster,
    primary: rules.player,
    players: rules.players,
  });
  installObjectivesState(runtime, { victory: rules.victory });
  // Avant Map et Plants, qui lisent les attributs et lui remettent des effets.
  installAttributeState(runtime.world);
  installMapState(
    runtime.world,
    rules.map?.gridWidth ?? DEFAULT_GRID_WIDTH,
    rules.map?.gridHeight ?? DEFAULT_GRID_HEIGHT,
  );
  const createdCards = (rules.customCards ?? []).map(createCustomCard);
  installPlantsState(runtime, {
    balance: {
      birthShapes: rules.gameData?.birthShapes,
      growthCycles: rules.gameData?.growthCycles,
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
  installCardsState(runtime, {
    definitions: CARD_DEFINITIONS,
    createdCards,
    initialHand: rules.initialHand,
    rules: rules.cardRules,
  });
}
