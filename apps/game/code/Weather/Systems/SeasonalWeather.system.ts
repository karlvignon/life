import { SeasonStateResource } from "../../Core/Contracts/Season.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  SeasonalWeatherResource,
  WeatherConfigResource,
} from "../Resources/Weather.resource";
import { computeSeasonalWeather } from "../Utilities/WeatherMath";

/** Calcule la météo saisonnière une fois par cycle. */
export class SeasonalWeatherSystem implements System {
  readonly name = "weather.seasonal";
  readonly phase = SystemPhase.PreSimulation;
  /** Après la saison (-90), avant toute règle qui lit la météo. */
  readonly priority = -80;
  readonly reads = [SeasonStateResource, WeatherConfigResource] as const;
  readonly writes = [SeasonalWeatherResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const { transition } = world.resources.get(SeasonStateResource);
    const seasonal = world.resources.get(SeasonalWeatherResource);
    if (seasonal.cycle === transition.currentCycle) return;

    const values = computeSeasonalWeather(
      transition,
      world.resources.get(WeatherConfigResource),
    );
    seasonal.cycle = transition.currentCycle;
    seasonal.season = transition.currentSeason.name;
    seasonal.windStrength = values.windStrength;
    seasonal.degrees = values.degrees;
  }
}
