import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import { PreSimulationStage } from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { WEATHER_SYSTEMS } from "../SystemNames";
import { SystemPhase } from "../../Core/ECS/System";
import { SeasonalWeatherResource } from "../Resources/Weather.resource";
import {
  WeatherOverrideResource,
  WeatherUiEvents,
} from "../Resources/WeatherOverride.resource";
import { isValidWeatherOverride } from "../Utilities/WeatherMath";

/**
 * Applique l'intention d'override, puis compose la météo effective :
 * l'override masque la météo saisonnière sans l'altérer. Le snapshot n'est
 * remplacé que s'il change.
 */
export class WeatherPublishSystem implements System {
  readonly name = WEATHER_SYSTEMS.publish;
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = PreSimulationStage.Environment;
  readonly after = [WEATHER_SYSTEMS.seasonal] as const;
  readonly reads = [SeasonalWeatherResource, WeatherUiEvents.resource] as const;
  readonly writes = [WeatherOverrideResource, WeatherSnapshotResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const seasonal = world.resources.get(SeasonalWeatherResource);
    const override = world.resources.get(WeatherOverrideResource);
    for (const intent of WeatherUiEvents.of(world).read("weather:override")) {
      // Une demande invalide est refusée : l'override précédent reste.
      if (intent.override === null) override.value = null;
      else if (isValidWeatherOverride(intent.override)) {
        override.value = Object.freeze({
          enabled: intent.override.enabled,
          windStrength: intent.override.windStrength,
          degrees: intent.override.degrees,
        });
      }
    }
    const values = override.value?.enabled ? override.value : seasonal;

    const current = world.resources.get(WeatherSnapshotResource);
    if (
      current.cycle === seasonal.cycle &&
      current.season === seasonal.season &&
      current.windStrength === values.windStrength &&
      current.degrees === values.degrees
    ) {
      return;
    }
    world.resources.set(
      WeatherSnapshotResource,
      Object.freeze({
        cycle: seasonal.cycle,
        season: seasonal.season,
        windStrength: values.windStrength,
        degrees: values.degrees,
      }),
    );
  }
}
