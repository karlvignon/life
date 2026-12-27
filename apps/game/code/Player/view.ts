import { createUiLayer } from "../Core/view";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { PlayerSelectorRenderer } from "./Rendering/PlayerSelector.renderer";
import { StaminaRenderer } from "./Rendering/Stamina.renderer";
import { PlayerHudViewResource } from "./Resources/PlayerHudView.resource";
import { PlayerUiEvents } from "@/client/code/Player/Resources/PlayerUiEvents.resource";
import { PlayerHudRenderSystem } from "./Systems/PlayerHudRender.system";
import { playerSelectionOptions } from "@/client/code/Player/Utilities/PlayerSelectionOptions";

/** Sélecteur de joueur et jauge de stamina PixiJS. */
export function registerPlayerHud(runtime: GameRuntime): void {
  const world = runtime.world;
  const layer = createUiLayer(runtime, "playerHudLayer");
  // Le sélecteur ne propose que les joueurs que ce client peut incarner.
  const selector = new PlayerSelectorRenderer(
    playerSelectionOptions(world),
    PlayerUiEvents.of(world),
  );
  const stamina = new StaminaRenderer();
  layer.addChild(selector, stamina);
  runtime
    .addResource(PlayerHudViewResource, {
      layer,
      selector,
      stamina,
      renderedPlayer: null,
      renderedScreenRevision: -1,
    })
    .addSystem(new PlayerHudRenderSystem());
}
