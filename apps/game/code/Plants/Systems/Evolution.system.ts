import { PlantsBalanceResource } from "../../Plants/Resources/PlantsBalance.resource";
import { packIndex } from "@/shared/contracts/Grid";
import {
  createCellAttributeReader,
  ModifierStoreResource,
} from "../../Attributes/main";
import {
  CellGridResource,
  GridPositionComponentType,
  LivingCellTag,
  OwnershipComponentType,
  ReproductionComponentType,
  RotationComponentType,
} from "../../Core/Contracts/Cell.contract";
import {
  simulationStepActive,
  SimulationStepResource,
} from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { PLANTS_SYSTEMS } from "../SystemNames";
import { BehaviorSetComponentType } from "../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { LifecycleStateComponentType } from "../Components/LifecycleState.component";
import { BehaviorCatalogResource } from "../Resources/BehaviorCatalog.resource";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipeline.resource";
import {
  createCellGrowthReader,
  effectiveReproductionPoints,
} from "../Utilities/CellGrowth";
import { computeEvolutionGenerations } from "../Behaviors/Evolution/GenerationComputation";

/**
 * Ouvre le pas : fige l'état des cellules et calcule, essence par essence,
 * la génération suivante. Les systèmes Plants qui suivent en partent.
 */
export class EvolutionSystem implements System {
  readonly name = PLANTS_SYSTEMS.evolution;
  readonly phase = SystemPhase.Simulation;
  readonly runIf = simulationStepActive;
  readonly reads = [
    CellGridResource,
    SimulationStepResource,
    EssenceCatalogResource,
    BehaviorCatalogResource,
    PlantsBalanceResource,
    LivingCellTag,
    GridPositionComponentType,
    EssenceRefComponentType,
    ReproductionComponentType,
    OwnershipComponentType,
    RotationComponentType,
    BehaviorSetComponentType,
    LifecycleStateComponentType,
    ModifierStoreResource,
  ];
  readonly writes = [EvolutionPipelineResource];

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const cycle = world.resources.get(SimulationStepResource).cycle;
    const pipeline = world.resources.get(EvolutionPipelineResource);
    const grid = world.resources.get(CellGridResource);
    const growthOf = createCellGrowthReader(world);
    const attributes = createCellAttributeReader(world);
    const cells = [
      ...world.query(
        LivingCellTag,
        GridPositionComponentType,
        EssenceRefComponentType,
        ReproductionComponentType,
        OwnershipComponentType,
        RotationComponentType,
        BehaviorSetComponentType,
      ),
    ].map(
      ([
        entityId,
        ,
        position,
        essence,
        ,
        ownership,
        rotation,
        behaviorSet,
      ]) => ({
        entityId,
        index: packIndex(position.x, position.y, grid.width),
        essenceId: essence.essenceId,
        // Une cellule qui pousse ne peut payer aucune naissance.
        reproductionPoints: effectiveReproductionPoints(
          growthOf(entityId),
          attributes.current(entityId, "reproductionPoints"),
        ),
        playerId: ownership.playerId,
        teamId: ownership.teamId,
        rotationDegrees: rotation.degrees,
        behaviors: behaviorSet.behaviors,
      }),
    );
    const snapshot = Object.freeze({
      bounds: Object.freeze({ width: grid.width, height: grid.height }),
      cycle,
      cells: Object.freeze(cells),
    });
    pipeline.reset(snapshot);
    // Sans données d'équilibrage (simulation isolée), les formes de naissance
    // de lancement s'appliquent.
    const balance = world.resources.tryGet(PlantsBalanceResource);
    pipeline.generations = computeEvolutionGenerations(
      snapshot,
      world.resources.get(EssenceCatalogResource),
      world.resources.get(BehaviorCatalogResource),
      balance && {
        birthShapeOf: (familyId) => balance.getBirthShape(familyId),
      },
    );
  }
}
