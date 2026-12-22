import {
  AttributeChangeLogResource,
  createEffectApplier,
  type EffectContext,
} from "../../Attributes/main";
import {
  CellCommandGatewayResource,
  CellRevisionResource,
} from "../../Core/Contracts/Cell.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { PLANTS_SYSTEMS } from "../SystemNames";
import { simulationStepActive } from "../../Core/Contracts/Simulation.contract";
import { DyingTag } from "../Components/LifecycleState.component";
import { createInitialCellState } from "../Definitions/EssenceDefinition";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipeline.resource";
import { mergeGenerations } from "../Behaviors/Evolution/GenerationMerge";

/** Coût payé par la cellule qui se reproduit : sans autre source qu'elle. */
const REPRODUCTION: EffectContext = Object.freeze({ cause: "reproduction" });

export class GenerationMergeSystem implements System {
  readonly name = PLANTS_SYSTEMS.generationMerge;
  readonly phase = SystemPhase.Simulation;
  readonly runIf = simulationStepActive;
  readonly after = [PLANTS_SYSTEMS.behaviorInheritance] as const;
  readonly reads = [EvolutionPipelineResource, EssenceCatalogResource];
  readonly writes = [
    // Vitalité, reproduction et modificateurs ne changent que par effets :
    // la façade des effets le déclare pour eux.
    AttributeChangeLogResource,
    CellRevisionResource,
    CellCommandGatewayResource,
    DyingTag,
  ];

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const pipeline = world.resources.get(EvolutionPipelineResource);
    if (!pipeline.snapshot || !pipeline.competition) return;
    const gateway = world.resources.get(CellCommandGatewayResource);
    const essences = world.resources.get(EssenceCatalogResource);
    const next = mergeGenerations(
      pipeline.snapshot.cells,
      pipeline.generations,
      pipeline.competition.acceptedBirths,
    );
    const effects = createEffectApplier(world, commands);
    const { width } = pipeline.snapshot.bounds;
    let stateChanged = false;
    for (const cell of pipeline.snapshot.cells) {
      const cost = pipeline.competition.reproductionCosts.get(cell.index) ?? 0;
      if (cost === 0 || !next.has(cell.index)) continue;
      // Seule une cellule adulte paie : sa reproductibilité du snapshot est
      // sa base. Le coût est un effet comme un autre.
      const outcome = effects.apply(
        {
          type: "attribute:add",
          attribute: "reproductionPoints",
          value: -cost,
        },
        {
          x: cell.index % width,
          y: Math.floor(cell.index / width),
          entity: cell.entityId,
        },
        REPRODUCTION,
      );
      if (outcome.applied) stateChanged = true;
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
      if (!next.has(cell.index)) commands.addTag(cell.entityId, DyingTag);
    }
    for (const [index, birth] of pipeline.competition.acceptedBirths) {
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
      });
    }
  }
}
