import { CARD_DEFINITIONS } from "@/shared/content/cards/Card.catalog";
import { createCustomCard } from "@/shared/content/cards/CustomCard";
import { DEFAULT_GRID_KIND } from "@/shared/content/map/mapGrid";
import { cardContentBehaviors } from "@/shared/content/matchContent";
import { installAttributeState } from "../Attributes/main";
import { installCardsState } from "../Cards/main";
import { installCoreState } from "../Core/main";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { installLootsState } from "../Loots/main";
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
  // La forme des cases décide de la grille, des catalogues et de l'affichage.
  const gridKind = rules.map?.gridKind ?? DEFAULT_GRID_KIND;
  // Avant Map et Plants, qui lisent les attributs et lui remettent des effets.
  installAttributeState(runtime.world);
  installMapState(
    runtime.world,
    rules.map?.gridWidth ?? DEFAULT_GRID_WIDTH,
    rules.map?.gridHeight ?? DEFAULT_GRID_HEIGHT,
    gridKind,
  );
  installLootsState(runtime.world);
  // Un dessin vaut pour le type de grille de la partie où il est fait.
  const createdCards = (rules.customCards ?? []).map((draft) =>
    createCustomCard(draft, gridKind),
  );
  installPlantsState(runtime, {
    balance: {
      birthShapes: rules.gameData?.birthShapes,
      growthCycles: rules.gameData?.growthCycles,
    },
    gridKind,
    contentBehaviors: cardContentBehaviors(
      [...CARD_DEFINITIONS, ...createdCards],
      gridKind,
    ),
  });
  installCardsState(runtime, {
    definitions: CARD_DEFINITIONS,
    gridKind,
    createdCards,
    initialHand: rules.initialHand,
    rules: rules.cardRules,
  });
}
