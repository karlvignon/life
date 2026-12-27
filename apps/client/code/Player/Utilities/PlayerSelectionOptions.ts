import {
  ControlledPlayersResource,
  PlayerIdentityComponentType,
  TeamCatalogResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import type { World } from "../../Core/ECS/World";
import { teamLabelMessage } from "../../Core/I18n/content";
import { literal } from "../../Core/I18n/Message";
import type { PlayerSelectionOption } from "../Types/PlayerUi.type";

/**
 * Joueurs que le sélecteur propose : ceux que ce client peut incarner, dans
 * l'ordre de l'effectif. Fixés au lancement de la partie.
 */
export function playerSelectionOptions(world: World): PlayerSelectionOption[] {
  const teams = world.resources.get(TeamCatalogResource);
  const controlled = world.resources.get(ControlledPlayersResource);
  return [
    ...world.query(PlayerIdentityComponentType, TeamMembershipComponentType),
  ]
    .filter(([, identity]) => controlled.has(identity.playerId))
    .map(([, identity, membership]) => {
      const team = teams.get(membership.teamId)!;
      return {
        id: identity.playerId,
        label: literal(identity.label),
        teamId: team.id,
        teamLabel: teamLabelMessage(team.id, team.label),
        teamColor: team.color,
      };
    });
}
