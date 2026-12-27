import { TeamCatalogResource } from "../../Core/Contracts/Player.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  SporesExtractionResource,
  SporesResource,
} from "../Resources/Spores.resource";
import { MAP_SYSTEMS } from "../SystemNames";

/** Couleur d'un spore dont l'équipe n'a pas de couleur connue. */
export const DEFAULT_SPORE_COLOR = 0xe2e8f0;

/**
 * Extrait les spores à dessiner : leur case, et la couleur de leur équipe.
 * Un spore n'agit que pour son équipe : sa couleur dit à qui il sert.
 */
export class SporesExtractionSystem implements System {
  readonly name = MAP_SYSTEMS.sporesExtraction;
  readonly phase = SystemPhase.RenderExtraction;
  readonly reads = [SporesResource, TeamCatalogResource] as const;
  readonly writes = [SporesExtractionResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const store = world.resources.get(SporesResource);
    const extraction = world.resources.get(SporesExtractionResource);
    const sourceKey = String(store.revision);
    if (sourceKey === extraction.sourceKey) return;

    const teams = world.resources.tryGet(TeamCatalogResource);
    extraction.sourceKey = sourceKey;
    extraction.snapshot = {
      spores: [...store.byIndex.values()].map(({ x, y, teamId }) => ({
        x,
        y,
        color: teams?.get(teamId)?.color ?? DEFAULT_SPORE_COLOR,
      })),
    };
    extraction.revision++;
  }
}
