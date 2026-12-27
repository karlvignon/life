import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
  TeamCatalogResource,
  TeamMembershipComponentType,
} from "@/client/code/Core/Contracts/Player.contract";
import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { ObjectivesResource } from "@/client/code/Objectives/Resources/Objectives.resource";
import { OBJECTIVES_SYSTEMS } from "@/client/code/Objectives/SystemNames";
import {
  presentMatchBanner,
  presentScoreboard,
  teamScores,
} from "@/client/code/Objectives/Utilities/MatchScore";
import { ObjectivesViewResource } from "../Resources/ObjectivesView.resource";

/**
 * Publie le tableau des scores et le bandeau de fin de partie. Les magasins
 * ne réveillent l'interface que si ce qu'ils montrent change.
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
  ] as const;
  readonly writes = [ObjectivesViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const { ui } = world.resources.get(ObjectivesViewResource);
    const objectives = world.resources.get(ObjectivesResource);
    const teams = world.resources.get(TeamCatalogResource);

    const players = [
      ...world.query(PlayerIdentityComponentType, TeamMembershipComponentType),
    ].map(([, { playerId }, { teamId }]) => ({
      teamId,
      points: objectives.points.get(playerId) ?? 0,
    }));
    ui.scoreboard.set(
      presentScoreboard(
        teamScores(teams.values(), players),
        objectives.sacredTreesToWin,
      ),
    );
    // Vu par le joueur actif : sa victoire est la défaite des autres équipes.
    const { entity } = world.resources.get(SelectedPlayerResource);
    ui.banner.set(
      presentMatchBanner(
        objectives.winnerTeamId === null
          ? undefined
          : teams.get(objectives.winnerTeamId),
        world.requireComponent(entity, TeamMembershipComponentType).teamId,
      ),
    );
  }
}
