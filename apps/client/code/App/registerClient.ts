import { installGameState } from "./installGameState";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { registerCardsClient } from "../Cards/main";
import { registerCoreClient } from "../Core/main";
import type { GamePlatform } from "../Core/Runtime/Platform";
import { registerLootsExtraction } from "../Loots/main";
import { registerMapExtraction } from "../Map/main";
import { registerNetClient } from "../Net/main";
import { registerPlayerClient } from "../Player/main";
import { type GameConfig, gameRulesOf } from "./GameConfig";

/**
 * Racine de composition du client, sans affichage : le monde de la partie
 * monté avec les règles reçues, puis les entrées et les extractions du
 * joueur local, l'application des trames et l'envoi des commandes. Le client
 * n'a aucune règle de jeu : il refait ce que l'autorité lui envoie.
 *
 * Rien ici ne charge PixiJS : `registerGamePresentation` ajoute le rendu.
 */
export function registerClient(
  runtime: GameRuntime,
  platform: GamePlatform,
  config: GameConfig = {},
): void {
  installGameState(runtime, gameRulesOf(config));
  registerCoreClient(runtime, platform, {
    controls: config.controls,
    devSettings: {
      chunkRenderDebugEnabled:
        config.devOptions?.display.displayChunkRender ?? false,
      ...config.devSettings,
    },
  });
  registerPlayerClient(runtime, { controlled: config.controlledPlayers });
  // Caméra, survol et extractions, sans Pixi.
  registerMapExtraction(runtime, config.map);
  registerLootsExtraction(runtime);
  registerCardsClient(runtime);
  // En dernier : la réplication refait l'état de toutes les autres.
  registerNetClient(runtime);
}
