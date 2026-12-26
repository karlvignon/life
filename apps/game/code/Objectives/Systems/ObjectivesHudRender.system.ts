import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
  TeamCatalogResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { ScreenSizeResource } from "../../Core/Runtime/ClientResources";
import { layoutUiLayer } from "../../Core/view";
import { ObjectivesResource } from "../Resources/Objectives.resource";
import { ObjectivesHudViewResource } from "../Resources/ObjectivesHudView.resource";
import { OBJECTIVES_SYSTEMS } from "../SystemNames";
import {
  presentMatchBanner,
  presentScoreboard,
  teamScores,
} from "../Utilities/MatchScore";

/**
 * Tableau des scores et bandeau de fin de partie. Les vues ne redessinent
 * rien tant que ce qu'elles montrent ne change pas.
 */
export class ObjectivesHudRenderSystem implements System {
  readonly name = OBJECTIVES_SYSTEMS.hudRender;
  readonly phase = SystemPhase.Render;
  readonly reads = [
    ObjectivesResource,
    TeamCatalogResource,
    PlayerIdentityComponentType,
    TeamMembershipComponentType,
    SelectedPlayerResource,
    ScreenSizeResource,
  ] as const;
  readonly writes = [ObjectivesHudViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(ObjectivesHudViewResource);
    const screen = world.resources.get(ScreenSizeResource);
    const objectives = world.resources.get(ObjectivesResource);
    const teams = world.resources.get(TeamCatalogResource);

    if (view.renderedScreenRevision !== screen.revision) {
      layoutUiLayer(view.layer, screen);
      view.scoreboard.layoutWithinParent(screen);
      view.banner.layoutWithinParent(screen);
      view.renderedScreenRevision = screen.revision;
    }

    const players = [
      ...world.query(PlayerIdentityComponentType, TeamMembershipComponentType),
    ].map(([, { playerId }, { teamId }]) => ({
      teamId,
      points: objectives.points.get(playerId) ?? 0,
    }));
    view.scoreboard.sync(
      presentScoreboard(
        teamScores(teams.values(), players),
        objectives.sacredTreesToWin,
      ),
    );
    // Vu par le joueur actif : sa victoire est la défaite des autres équipes.
    const { entity } = world.resources.get(SelectedPlayerResource);
    view.banner.show(
      presentMatchBanner(
        objectives.winnerTeamId === null
          ? undefined
          : teams.get(objectives.winnerTeamId),
        world.requireComponent(entity, TeamMembershipComponentType).teamId,
      ),
    );
  }
}
