import {
  CellChangeLogResource,
  CellRevisionResource,
  GridPositionComponentType,
  LivingCellComponentType,
  SimulationCycleResource,
} from "../../Core/Contracts/Cell.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { GameBalanceResource } from "../../Core/Runtime/RuntimeResources";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { LifecycleStateComponentType } from "../Components/LifecycleState.component";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipeline.resource";
import { createCellGrowthReader } from "../Utilities/CellGrowth";

/**
 * Signale, une fois par pas de simulation, les cellules dont la taille change
 * avec le cycle : elles sont redessinées jusqu'à leur taille adulte.
 */
export class GrowthSystem implements System {
  readonly name = "plants.growth";
  readonly phase = SystemPhase.Simulation;
  readonly after = ["plants.evolution"];
  readonly reads = [
    EvolutionPipelineResource,
    SimulationCycleResource,
    GameBalanceResource,
    EssenceCatalogResource,
    LivingCellComponentType,
    GridPositionComponentType,
    EssenceRefComponentType,
    LifecycleStateComponentType,
  ];
  readonly writes = [CellRevisionResource, CellChangeLogResource];

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    if (!world.resources.get(EvolutionPipelineResource).stepActive) return;
    const growthOf = createCellGrowthReader(world);
    const changeLog = world.resources.get(CellChangeLogResource);
    let sizeChanged = false;

    for (const [entity, , position, essenceRef] of world.query(
      LivingCellComponentType,
      GridPositionComponentType,
      EssenceRefComponentType,
    )) {
      const { age, growthCycles } = growthOf(entity);
      // Une cellule apparue ce cycle est déjà signalée par sa naissance, et
      // une adulte de longue date ne change plus.
      if (age < 1 || age > growthCycles) continue;
      changeLog.push({
        x: position.x,
        y: position.y,
        alive: true,
        essenceId: essenceRef.essenceId,
      });
      sizeChanged = true;
    }

    if (sizeChanged) {
      commands.defer(() =>
        world.resources.get(CellRevisionResource).increment(),
      );
    }
  }
}
