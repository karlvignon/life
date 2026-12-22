import { PlantsBalanceResource } from "../../Plants/Resources/PlantsBalance.resource";
import {
  AttributeChangeLogResource,
  createEffectApplier,
  type EffectApplier,
} from "../../Attributes/main";
import {
  CellChangeLogResource,
  CellRevisionResource,
  GridPositionComponentType,
  LivingCellTag,
} from "../../Core/Contracts/Cell.contract";
import {
  simulationStepActive,
  SimulationStepResource,
} from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { PLANTS_SYSTEMS } from "../SystemNames";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { LifecycleStateComponentType } from "../Components/LifecycleState.component";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipeline.resource";
import { createCellGrowthReader } from "../Utilities/CellGrowth";

/**
 * Signale, une fois par pas de simulation, les cellules dont la taille change
 * avec le cycle : elles sont redessinées jusqu'à leur taille adulte.
 *
 * Le cycle où une cellule devient adulte, ses modificateurs innés se mettent
 * à agir : le moteur d'attributs rétablit alors ses invariants.
 */
export class GrowthSystem implements System {
  readonly name = PLANTS_SYSTEMS.growth;
  readonly phase = SystemPhase.Simulation;
  readonly after = [PLANTS_SYSTEMS.evolution] as const;
  readonly runIf = simulationStepActive;
  readonly reads = [
    EvolutionPipelineResource,
    SimulationStepResource,
    PlantsBalanceResource,
    EssenceCatalogResource,
    LivingCellTag,
    GridPositionComponentType,
    EssenceRefComponentType,
    LifecycleStateComponentType,
  ];
  readonly writes = [
    CellRevisionResource,
    CellChangeLogResource,
    AttributeChangeLogResource,
  ];

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const growthOf = createCellGrowthReader(world);
    const changeLog = world.resources.get(CellChangeLogResource);
    let effects: EffectApplier | null = null;
    let sizeChanged = false;

    for (const [entity, , position, essenceRef] of world.query(
      LivingCellTag,
      GridPositionComponentType,
      EssenceRefComponentType,
    )) {
      const { age, growthCycles } = growthOf(entity);
      // Une cellule apparue ce cycle est déjà signalée par sa naissance, et
      // une adulte de longue date ne change plus.
      if (age < 1 || age > growthCycles) continue;
      if (age === growthCycles) {
        effects ??= createEffectApplier(world, commands);
        effects.refresh(entity);
      }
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
