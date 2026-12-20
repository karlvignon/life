import { packIndex } from "@/shared/contracts/Grid";
import {
  CellGridResource,
  GridPositionComponentType,
  LivingCellComponentType,
  OwnershipComponentType,
  ReproductionComponentType,
  RotationComponentType,
  SimulationCycleResource,
} from "../../Core/Contracts/Cell.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { GameBalanceResource } from "../../Core/Runtime/RuntimeResources";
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
import { computeEvolutionGenerations } from "../Utilities/EvolutionAlgorithms";

export class EvolutionSystem implements System {
  readonly name = "plants.evolution";
  readonly phase = SystemPhase.Simulation;
  readonly reads = [
    CellGridResource,
    SimulationCycleResource,
    EssenceCatalogResource,
    BehaviorCatalogResource,
    GameBalanceResource,
    LivingCellComponentType,
    GridPositionComponentType,
    EssenceRefComponentType,
    ReproductionComponentType,
    OwnershipComponentType,
    RotationComponentType,
    BehaviorSetComponentType,
    LifecycleStateComponentType,
  ];
  readonly writes = [EvolutionPipelineResource];

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const cycle = world.resources.get(SimulationCycleResource).current;
    const pipeline = world.resources.get(EvolutionPipelineResource);
    // Un pas de simulation s'exécute une seule fois par cycle : les frames
    // intermédiaires désactivent tout le pipeline Plants.
    pipeline.stepActive = cycle > 0 && pipeline.cycle !== cycle;
    if (!pipeline.stepActive) return;
    const grid = world.resources.get(CellGridResource);
    const growthOf = createCellGrowthReader(world);
    const cells = [
      ...world.query(
        LivingCellComponentType,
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
        reproduction,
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
          reproduction.points,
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
    pipeline.reset(cycle, snapshot);
    // Sans données d'équilibrage (simulation isolée), les formes de naissance
    // de lancement s'appliquent.
    const balance = world.resources.tryGet(GameBalanceResource);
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
