import {
  LivingCellComponentType,
  CellGridResource,
  CellModifierStoreResource,
  CellRevisionResource,
  GridPositionComponentType,
  SimulationCycleResource,
  VitalityComponentType,
  WeatherSnapshotResource,
} from "../../Core/Contracts/Cell.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { EssenceRefComponentType } from "../Components/EssenceRefComponent";
import { BehaviorCatalogResource } from "../Resources/BehaviorCatalogResource";
import { EssenceCatalogResource } from "../Resources/EssenceCatalogResource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipelineResource";

export class WeatherEffectSystem implements System {
  readonly name = "plants.weather-effects";
  readonly phase = SystemPhase.Simulation;
  readonly after = ["plants.generation-merge"];
  readonly reads = [
    WeatherSnapshotResource,
    SimulationCycleResource,
    EssenceCatalogResource,
    BehaviorCatalogResource,
    CellGridResource,
    CellModifierStoreResource,
    EvolutionPipelineResource,
  ];
  readonly writes = [VitalityComponentType, CellRevisionResource];

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const weather = world.resources.tryGet(WeatherSnapshotResource);
    if (!weather) return;
    const cycle = world.resources.get(SimulationCycleResource).current;
    const essences = world.resources.get(EssenceCatalogResource);
    const behaviors = world.resources.get(BehaviorCatalogResource);
    const pipeline = world.resources.get(EvolutionPipelineResource);
    const grid = world.resources.get(CellGridResource);
    const modifierStore = world.resources.get(CellModifierStoreResource);
    const dying = pipeline.dyingEntityIds;
    const cells = [
      ...world.query(
        LivingCellComponentType,
        GridPositionComponentType,
        EssenceRefComponentType,
        VitalityComponentType,
      ),
    ];
    for (const [entity, , position, essenceRef, vitality] of cells) {
      if (dying.has(entity)) continue;
      const modifiers = modifierStore.get(position.y * grid.width + position.x);
      const localWeather = modifiers.reduce(
        (values, modifier) => ({
          ...values,
          [modifier.property]:
            modifier.mode === "absolute"
              ? values[modifier.property] + modifier.value
              : values[modifier.property] * (1 + modifier.value),
        }),
        { degrees: weather.degrees, windStrength: weather.windStrength },
      );
      let lifeDelta = 0;
      for (const id of essences.get(essenceRef.essenceId).weatherBehaviorIds) {
        const definition = behaviors.get(id);
        if (
          definition.kind === "weather.cold-damage" &&
          localWeather.degrees < definition.thresholdDegrees &&
          cycle % definition.every === 0
        )
          lifeDelta -= definition.lifeLoss;
      }
      if (lifeDelta === 0) continue;
      const next = {
        life: vitality.life + lifeDelta,
        maximumLife: vitality.maximumLife,
      };
      commands.addComponent(entity, VitalityComponentType, next);
      commands.defer(() =>
        world.resources.get(CellRevisionResource).increment(),
      );
      if (next.life <= 0) {
        pipeline.dyingEntityIds = new Set([...pipeline.dyingEntityIds, entity]);
      }
    }
  }
}
