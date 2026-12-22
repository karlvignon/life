import { SeasonStateResource } from "../../Core/Contracts/Season.contract";
import { PreSimulationStage } from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { SEASON_SYSTEMS } from "../../Season/main";
import { WEATHER_SYSTEMS } from "../SystemNames";
import { SystemPhase } from "../../Core/ECS/System";
import {
  SeasonalWeatherResource,
  WeatherConfigResource,
} from "../Resources/Weather.resource";
import { computeSeasonalWeather } from "../Utilities/WeatherMath";

/** Calcule la météo saisonnière une fois par cycle. */
export class SeasonalWeatherSystem implements System {
  readonly name = WEATHER_SYSTEMS.seasonal;
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = PreSimulationStage.Environment;
  readonly after = [SEASON_SYSTEMS.progress] as const;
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
