import {
  ControlledPlayersResource,
  PlayerIdentityComponentType,
  TeamCatalogResource,
  TeamMembershipComponentType,
} from "../Core/Contracts/Player.contract";
import { createUiLayer } from "../Core/view";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import { PlayerSelectorRenderer } from "./Rendering/PlayerSelector.renderer";
import { StaminaRenderer } from "./Rendering/Stamina.renderer";
import { PlayerHudViewResource } from "./Resources/PlayerHudView.resource";
import { PlayerUiEvents } from "./Resources/PlayerUiEvents.resource";
import { PlayerHudRenderSystem } from "./Systems/PlayerHudRender.system";
import type { PlayerSelectionOption } from "./Types/PlayerUi.type";

/** Sélecteur de joueur et jauge de stamina PixiJS. */
export function registerPlayerHud(runtime: GameRuntime): void {
  const world = runtime.world;
  const teams = world.resources.get(TeamCatalogResource);
  const controlled = world.resources.get(ControlledPlayersResource);
  // Le sélecteur ne propose que les joueurs que ce client peut incarner.
  const options: PlayerSelectionOption[] = [
    ...world.query(PlayerIdentityComponentType, TeamMembershipComponentType),
  ]
    .filter(([, identity]) => controlled.has(identity.playerId))
    .map(([, identity, membership]) => {
      const team = teams.get(membership.teamId)!;
      return {
        id: identity.playerId,
        label: identity.label,
        teamId: team.id,
        teamLabel: team.label,
        teamColor: team.color,
      };
    });

  const layer = createUiLayer(runtime, "playerHudLayer");
  const selector = new PlayerSelectorRenderer(
    options,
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
