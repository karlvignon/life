import {
  CellCommandGatewayResource,
  CellRevisionResource,
  ReproductionComponentType,
} from "../../Core/Contracts/Cell.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { createInitialCellState } from "../Definitions/EssenceDefinition";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipeline.resource";
import { mergeGenerations } from "../Utilities/EvolutionAlgorithms";

export class GenerationMergeSystem implements System {
  readonly name = "plants.generation-merge";
  readonly phase = SystemPhase.Simulation;
  readonly after = ["plants.behavior-inheritance"];
  readonly reads = [
    EvolutionPipelineResource,
    EssenceCatalogResource,
    CellCommandGatewayResource,
  ];
  readonly writes = [ReproductionComponentType, CellRevisionResource];

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const pipeline = world.resources.get(EvolutionPipelineResource);
    if (!pipeline.stepActive || !pipeline.snapshot || !pipeline.competition)
      return;
    const gateway = world.resources.get(CellCommandGatewayResource);
    const essences = world.resources.get(EssenceCatalogResource);
    const next = mergeGenerations(
      pipeline.snapshot.cells,
      pipeline.generations,
      pipeline.acceptedBirths,
    );
    let stateChanged = false;
    for (const cell of pipeline.snapshot.cells) {
      const cost = pipeline.competition.reproductionCosts.get(cell.index) ?? 0;
      if (cost === 0 || !next.has(cell.index)) continue;
      world.requireComponent(cell.entityId, ReproductionComponentType).points =
        cell.reproductionPoints - cost;
      stateChanged = true;
    }
    if (stateChanged) {
      commands.defer(() =>
        world.resources.get(CellRevisionResource).increment(),
      );
    }
    // Les mourants restent en vie jusqu'à LifecycleSystem, qui exécute leurs
    // hooks de mort avant de les détruire.
    const occupied = new Set<number>();
    for (const cell of pipeline.snapshot.cells) {
      occupied.add(cell.index);
      if (!next.has(cell.index)) pipeline.dying.add(cell.entityId);
    }
    for (const [index, birth] of pipeline.acceptedBirths) {
      if (occupied.has(index)) continue;
      const definition = essences.get(birth.essenceId);
      const initial = createInitialCellState(definition);
      const inheritedReproduction = Math.min(
        ...birth.parentIndices.map((parentIndex) =>
          pipeline.competition!.remainingReproduction.get(parentIndex)!,
        ),
      );
      gateway.spawn(world, commands, {
        x: index % pipeline.snapshot.bounds.width,
        y: Math.floor(index / pipeline.snapshot.bounds.width),
        essenceId: birth.essenceId,
        life: initial.life,
        maximumLife: initial.maximumLife,
        reproductionPoints: inheritedReproduction,
        playerId: birth.playerId,
        teamId: birth.teamId,
        rotationDegrees: birth.rotationDegrees,
        behaviors: pipeline.inheritedBehaviors.get(index) ?? [],
        lifecycleCause: "simulation",
      });
    }
  }
}
