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
import { BehaviorSetComponentType } from "../Components/BehaviorSetComponent";
import { EssenceRefComponentType } from "../Components/EssenceRefComponent";
import { BehaviorCatalogResource } from "../Resources/BehaviorCatalogResource";
import { EssenceCatalogResource } from "../Resources/EssenceCatalogResource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipelineResource";
import { computeEvolutionGenerations } from "./EvolutionAlgorithms";

export class EvolutionSystem implements System {
  readonly name = "plants.evolution";
  readonly phase = SystemPhase.Simulation;
  readonly reads = [
    CellGridResource,
    SimulationCycleResource,
    EssenceCatalogResource,
    BehaviorCatalogResource,
    LivingCellComponentType,
    GridPositionComponentType,
    EssenceRefComponentType,
    ReproductionComponentType,
    OwnershipComponentType,
    RotationComponentType,
    BehaviorSetComponentType,
  ];
  readonly writes = [EvolutionPipelineResource];

  constructor(readonly after: readonly string[] = []) {}

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const cycle = world.resources.get(SimulationCycleResource).current;
    const pipeline = world.resources.get(EvolutionPipelineResource);
    if (cycle <= 0 || pipeline.cycle === cycle) return;
    const grid = world.resources.get(CellGridResource);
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
        index: position.y * grid.width + position.x,
        essenceId: essence.essenceId,
        reproductionPoints: reproduction.points,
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
    pipeline.generations = computeEvolutionGenerations(
      snapshot,
      world.resources.get(EssenceCatalogResource),
      world.resources.get(BehaviorCatalogResource),
    );
  }
}
