import type { WeatherSnapshot } from "@/shared/contracts/Weather";
import {
  LivingCellComponentType,
  CellChangeLogResource,
  CellGridResource,
  CellModifierStoreResource,
  CellRevisionResource,
  GridPositionComponentType,
  SimulationCycleResource,
  VitalityComponentType,
  WeatherSnapshotResource,
  type EnvironmentalModifierRecord,
} from "../../Core/Contracts/Cell.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import type { BehaviorDefinition } from "../Definitions/BehaviorDefinition";
import { BehaviorCatalogResource } from "../Resources/BehaviorCatalog.resource";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipeline.resource";

type LocalWeather = Pick<WeatherSnapshot, "degrees" | "windStrength">;

/**
 * Applique les répercussions météo une fois par pas de simulation, après
 * matérialisation des naissances du cycle (point de synchronisation).
 */
export class WeatherEffectSystem implements System {
  readonly name = "plants.weather-effects";
  readonly phase = SystemPhase.Simulation;
  readonly after = ["plants.generation-merge"];
  readonly flushCommandsBefore = true;
  readonly reads = [
    WeatherSnapshotResource,
    SimulationCycleResource,
    EssenceCatalogResource,
    BehaviorCatalogResource,
    CellGridResource,
    CellModifierStoreResource,
    LivingCellComponentType,
    GridPositionComponentType,
    EssenceRefComponentType,
  ];
  readonly writes = [
    VitalityComponentType,
    EvolutionPipelineResource,
    CellRevisionResource,
    CellChangeLogResource,
  ];

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const pipeline = world.resources.get(EvolutionPipelineResource);
    if (!pipeline.stepActive) return;
    const weather = world.resources.tryGet(WeatherSnapshotResource);
    if (!weather) return;
    const cycle = world.resources.get(SimulationCycleResource).current;
    const essences = world.resources.get(EssenceCatalogResource);
    const behaviors = world.resources.get(BehaviorCatalogResource);
    const grid = world.resources.get(CellGridResource);
    const modifierStore = world.resources.get(CellModifierStoreResource);
    const changeLog = world.resources.get(CellChangeLogResource);
    let stateChanged = false;

    for (const [entity, , position, essenceRef, vitality] of world.query(
      LivingCellComponentType,
      GridPositionComponentType,
      EssenceRefComponentType,
      VitalityComponentType,
    )) {
      if (pipeline.dying.has(entity)) continue;
      const weatherBehaviorIds = essences.get(
        essenceRef.essenceId,
      ).weatherBehaviorIds;
      if (weatherBehaviorIds.length === 0) continue;
      const localWeather = applyModifiers(
        weather,
        modifierStore.get(position.y * grid.width + position.x),
      );
      let lifeDelta = 0;
      for (const id of weatherBehaviorIds) {
        lifeDelta += weatherLifeDelta(behaviors.get(id), localWeather, cycle);
      }
      if (lifeDelta === 0) continue;
      vitality.life += lifeDelta;
      changeLog.push({
        x: position.x,
        y: position.y,
        alive: true,
        essenceId: essenceRef.essenceId,
      });
      stateChanged = true;
      if (vitality.life <= 0) pipeline.dying.add(entity);
    }

    if (stateChanged) {
      commands.defer(() =>
        world.resources.get(CellRevisionResource).increment(),
      );
    }
  }
}

function applyModifiers(
  weather: LocalWeather,
  modifiers: ReadonlyArray<EnvironmentalModifierRecord>,
): LocalWeather {
  const local = {
    degrees: weather.degrees,
    windStrength: weather.windStrength,
  };
  for (const modifier of modifiers) {
    local[modifier.property] =
      modifier.mode === "absolute"
        ? local[modifier.property] + modifier.value
        : local[modifier.property] * (1 + modifier.value);
  }
  return local;
}

function weatherLifeDelta(
  definition: Readonly<BehaviorDefinition>,
  weather: LocalWeather,
  cycle: number,
): number {
  switch (definition.kind) {
    case "weather.cold-damage":
      return weather.degrees < definition.thresholdDegrees &&
        cycle % definition.every === 0
        ? -definition.lifeLoss
        : 0;
    default:
      return 0;
  }
}
