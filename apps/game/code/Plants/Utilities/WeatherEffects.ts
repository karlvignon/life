import type { WeatherValues } from "@/shared/contracts/Weather";
import type { BehaviorDefinition } from "../Definitions/BehaviorDefinition";

/** Météo vue par une cellule, modificateurs de sa case appliqués. */
export type LocalWeather = WeatherValues;

/** Fonction pure : variation de vie infligée par un comportement météo. */
export function weatherLifeDelta(
  definition: Readonly<BehaviorDefinition>,
  weather: LocalWeather,
  cycle: number,
): number {
  switch (definition.kind) {
    case "weather.min-degree-damage":
      return weather.degrees < definition.thresholdDegrees &&
        cycle % definition.every === 0
        ? -definition.lifeLoss
        : 0;
    case "weather.max-degree-damage":
      return weather.degrees > definition.thresholdDegrees &&
        cycle % definition.every === 0
        ? -definition.lifeLoss
        : 0;
    default:
      return 0;
  }
}
