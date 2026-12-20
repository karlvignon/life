import { WeatherSnapshotResource } from "../../Core/Contracts/Cell.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { DevSettingsResource } from "../../Core/Runtime/RuntimeResources";
import { SeasonalWeatherResource } from "../Resources/Weather.resource";
import { validateWeatherValues } from "../Utilities/WeatherMath";

/**
 * Compose la météo effective : l'override de debug masque la météo
 * saisonnière sans l'altérer. Le snapshot n'est remplacé que s'il change.
 */
export class WeatherPublishSystem implements System {
  readonly name = "weather.publish";
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = -80;
  readonly after = ["weather.seasonal"] as const;
  readonly reads = [SeasonalWeatherResource, DevSettingsResource] as const;
  readonly writes = [WeatherSnapshotResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const seasonal = world.resources.get(SeasonalWeatherResource);
    const override = world.resources.get(DevSettingsResource).weatherOverride;
    const values = override?.enabled ? override : seasonal;
    validateWeatherValues(values);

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
