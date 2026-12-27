import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { createUiLayer } from "../Core/view";
import { MatchBannerRenderer } from "./Rendering/MatchBanner.renderer";
import { ScoreboardRenderer } from "./Rendering/Scoreboard.renderer";
import { ObjectivesHudViewResource } from "./Resources/ObjectivesHudView.resource";
import { ObjectivesHudRenderSystem } from "./Systems/ObjectivesHudRender.system";

/**
 * Tableau des scores et bandeau de fin de partie PixiJS. À appeler après
 * `installObjectivesState` et `registerPlayerClient`.
 */
export function registerObjectivesHud(runtime: GameRuntime): void {
  const layer = createUiLayer(runtime, "objectivesHudLayer");
  const scoreboard = new ScoreboardRenderer();
  const banner = new MatchBannerRenderer();
  // Le bandeau en dernier : il passe au-dessus du tableau.
  layer.addChild(scoreboard, banner);
  runtime
    .addResource(ObjectivesHudViewResource, {
      layer,
      scoreboard,
      banner,
      renderedScreenRevision: -1,
    })
    .addSystem(new ObjectivesHudRenderSystem());
}
