import { ModifierStoreResource } from "../../Attributes/main";
import {
  CellGridResource,
  CellRevisionResource,
  CellSpatialResource,
  GridPositionComponentType,
  LivingCellTag,
  OwnershipComponentType,
} from "../../Core/Contracts/Cell.contract";
import {
  SelectedPlayerResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import { SeedRangeExtractionResource } from "../Resources/SeedRangeExtraction.resource";
import { unpackIndex } from "../Types/Grid.type";
import type {
  SeedRangeCellVisualState,
  SeedRangeSnapshot,
} from "../Types/Render.type";
import { collectSeedRangeCoverage } from "../Utilities/SeedRange";
import { selectedTeamId } from "../Utilities/SelectedTeam";

/**
 * Extrait les cases à portée de semis de l'équipe du joueur sélectionné :
 * celles où elle peut semer, et celles qu'une cellule occupe déjà. La portée
 * est commune à l'équipe, comme dans la règle de pose du serveur.
 */
export class SeedRangeExtractionSystem implements System {
  readonly name = "map.seed-range-extraction";
  readonly phase = SystemPhase.RenderExtraction;
  readonly reads = [
    CellRevisionResource,
    SimulationStepResource,
    CellGridResource,
    SelectedPlayerResource,
    ModifierStoreResource,
    CellSpatialResource,
    GridPositionComponentType,
    LivingCellTag,
    OwnershipComponentType,
    TeamMembershipComponentType,
  ] as const;
  readonly writes = [SeedRangeExtractionResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const extraction = world.resources.get(SeedRangeExtractionResource);
    const teamId = selectedTeamId(world);
    const grid = world.resources.get(CellGridResource);
    // La portée est un attribut : ses modificateurs expirent avec le cycle
    // sans toucher la révision de la carte.
    const sourceKey =
      teamId === null
        ? ""
        : [
            teamId,
            world.resources.get(CellRevisionResource).current,
            world.resources.get(SimulationStepResource).cycle,
            grid.width,
            grid.height,
          ].join(":");
    if (sourceKey === extraction.sourceKey) return;

    extraction.sourceKey = sourceKey;
    extraction.snapshot =
      teamId === null
        ? { freeCells: [], occupiedCells: [] }
        : extractSeedRange(world, teamId);
    extraction.revision++;
  }
}

function extractSeedRange(world: World, teamId: string): SeedRangeSnapshot {
  const grid = world.resources.get(CellGridResource);
  const spatial = world.resources.get(CellSpatialResource);
  const freeCells: SeedRangeCellVisualState[] = [];
  const occupiedCells: SeedRangeCellVisualState[] = [];
  for (const index of collectSeedRangeCoverage(world, teamId)) {
    const cells = spatial.hasCell(index) ? occupiedCells : freeCells;
    cells.push(unpackIndex(index, grid.width));
  }
  return { freeCells, occupiedCells };
}
