import { PlantsBalanceResource } from "../../Plants/Resources/PlantsBalance.resource";
import {
  AttributeChangeLogResource,
  createCellAttributeReader,
  createEffectApplier,
  type EffectContext,
  ModifierStoreResource,
} from "../../Attributes/main";
import {
  LivingCellTag,
  CellRevisionResource,
  GridPositionComponentType,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import {
  simulationStepActive,
  SimulationStepResource,
} from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { PLANTS_SYSTEMS } from "../SystemNames";
import { BehaviorSetComponentType } from "../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import {
  DyingTag,
  LifecycleStateComponentType,
} from "../Components/LifecycleState.component";
import { BehaviorCatalogResource } from "../Resources/BehaviorCatalog.resource";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";
import { weatherLifeDelta } from "../Behaviors/Weather/WeatherEffects";

/** La météo n'a pas de cellule source : l'effet vient du monde. */
const WEATHER: EffectContext = Object.freeze({ cause: "weather" });

/**
 * Applique les répercussions météo une fois par pas de simulation, après
 * matérialisation des naissances du cycle (point de synchronisation).
 *
 * Ce système ne décide que du montant : une perte de vie est un effet
 * `damage`, un gain un effet `heal`, appliqués par le moteur d'attributs. Une
 * cellule laissée sans vie est remise à LifecycleSystem, qui la fait mourir.
 */
export class WeatherEffectSystem implements System {
  readonly name = PLANTS_SYSTEMS.weatherEffects;
  readonly phase = SystemPhase.Simulation;
  readonly after = [PLANTS_SYSTEMS.generationMerge] as const;
  readonly flushCommandsBefore = true;
  readonly runIf = simulationStepActive;
  readonly reads = [
    WeatherSnapshotResource,
    SimulationStepResource,
    EssenceCatalogResource,
    BehaviorCatalogResource,
    ModifierStoreResource,
    LivingCellTag,
    GridPositionComponentType,
    EssenceRefComponentType,
    // Modificateurs innés : comportements et état de pousse de la cellule.
    BehaviorSetComponentType,
    LifecycleStateComponentType,
    PlantsBalanceResource,
  ];
  readonly writes = [
    DyingTag,
    // Vitalité, reproduction et modificateurs ne changent que par effets :
    // la façade des effets le déclare pour eux.
    AttributeChangeLogResource,
    CellRevisionResource,
  ];

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    if (!world.resources.has(WeatherSnapshotResource)) return;
    const cycle = world.resources.get(SimulationStepResource).cycle;
    const essences = world.resources.get(EssenceCatalogResource);
    const behaviors = world.resources.get(BehaviorCatalogResource);
    const attributes = createCellAttributeReader(world);
    const effects = createEffectApplier(world, commands, attributes);
    let stateChanged = false;

    for (const [entity, , position, essenceRef] of world
      .query(
        LivingCellTag,
        GridPositionComponentType,
        EssenceRefComponentType,
        VitalityComponentType,
        // Une cellule déjà condamnée par l'évolution ne subit plus la météo.
      )
      .without(DyingTag)) {
      const weatherBehaviorIds = essences.get(
        essenceRef.essenceId,
      ).weatherBehaviorIds;
      if (weatherBehaviorIds.length === 0) continue;
      // Météo vue par la cellule : modificateurs de sa case appliqués.
      const localWeather = {
        degrees: attributes.current(entity, "degrees"),
        windStrength: attributes.current(entity, "windStrength"),
      };
      let lifeDelta = 0;
      for (const id of weatherBehaviorIds) {
        lifeDelta += weatherLifeDelta(behaviors.get(id), localWeather, cycle);
      }
      if (lifeDelta === 0) continue;
      // Une perte de vie est un coup : la résistance de la cellule s'y
      // applique. Un gain ne dépasse pas sa vie maximale.
      const outcome = effects.apply(
        lifeDelta < 0
          ? { type: "damage", amount: -lifeDelta }
          : { type: "heal", amount: lifeDelta },
        { x: position.x, y: position.y, entity },
        WEATHER,
      );
      if (!outcome.applied) continue;
      stateChanged = true;
      if (outcome.lethal) commands.addTag(entity, DyingTag);
    }

    if (stateChanged) {
      commands.defer(() =>
        world.resources.get(CellRevisionResource).increment(),
      );
    }
  }
}
