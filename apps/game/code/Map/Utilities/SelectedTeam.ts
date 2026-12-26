import {
  SelectedPlayerResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import type { World } from "../../Core/ECS/World";
import type { TeamId } from "@/server/src/content/teams";

/** Équipe du joueur local actif ; null tant qu'aucun n'est sélectionné. */
export function selectedTeamId(world: World): TeamId | null {
  const selected = world.resources.tryGet(SelectedPlayerResource);
  if (!selected) return null;
  return (
    world.getComponent(selected.entity, TeamMembershipComponentType)?.teamId ??
    null
  );
}
