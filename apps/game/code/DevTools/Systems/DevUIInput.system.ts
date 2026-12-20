import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  DevSettingsResource,
  SimulationSpeedResource,
  uiEvents,
  UiEventsResource,
} from "../../Core/Runtime/RuntimeResources";
import { DevUIStateResource } from "../Resources/DevUIState.resource";
import {
  MAX_OVERRIDE_DEGREES,
  MAX_OVERRIDE_WIND_STRENGTH,
  MIN_OVERRIDE_DEGREES,
  MIN_OVERRIDE_WIND_STRENGTH,
  type DevUIEventMap,
} from "../Types/DevUI.type";

/**
 * Applique les intentions du panneau de debug aux réglages partagés
 * (`DevSettings`, vitesse de simulation). Les features lisent ces
 * ressources : aucune n'est notifiée directement.
 */
export class DevUIInputSystem implements System {
  readonly name = "dev-tools.ui-input";
  readonly phase = SystemPhase.Input;
  readonly reads = [UiEventsResource] as const;
  readonly writes = [
    DevUIStateResource,
    DevSettingsResource,
    SimulationSpeedResource,
  ] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const events = uiEvents<DevUIEventMap>(world);
    const state = world.resources.get(DevUIStateResource);
    const settings = world.resources.get(DevSettingsResource);

    for (const { normalized } of events.read("speed:change")) {
      state.setSpeedFromNormalized(normalized);
      world.resources.get(SimulationSpeedResource).stepsPerSecond =
        state.getSpeed();
    }
    for (const { disabled } of events.read("card-stamina-cost:toggle")) {
      state.setCardStaminaCostsDisabled(disabled);
      settings.cardStaminaCostsDisabled = disabled;
    }
    for (const { enabled } of events.read("reproductibility-map:toggle")) {
      state.setReproductibilityMapEnabled(enabled);
      settings.reproductibilityMapEnabled = enabled;
    }
    for (const { enabled } of events.read("seed-range-map:toggle")) {
      state.setSeedRangeMapEnabled(enabled);
      settings.seedRangeMapEnabled = enabled;
    }
    for (const { enabled } of events.read("team-colors:toggle")) {
      state.setTeamColorsEnabled(enabled);
      settings.teamColorsEnabled = enabled;
    }

    let overrideChanged = false;
    for (const { enabled } of events.read("weather-override:toggle")) {
      state.setWeatherOverrideEnabled(enabled);
      overrideChanged = true;
    }
    for (const { windStrength } of events.read(
      "weather-override:wind-change",
    )) {
      state.setWindStrength(
        denormalize(
          windStrength,
          MIN_OVERRIDE_WIND_STRENGTH,
          MAX_OVERRIDE_WIND_STRENGTH,
        ),
      );
      overrideChanged = true;
    }
    for (const { degrees } of events.read("weather-override:degrees-change")) {
      state.setDegrees(
        denormalize(degrees, MIN_OVERRIDE_DEGREES, MAX_OVERRIDE_DEGREES),
      );
      overrideChanged = true;
    }
    if (overrideChanged) {
      settings.weatherOverride = Object.freeze({
        enabled: state.isWeatherOverrideEnabled(),
        windStrength: state.getWindStrength(),
        degrees: state.getDegrees(),
      });
    }
  }
}

function denormalize(normalized: number, min: number, max: number): number {
  return min + Math.min(1, Math.max(0, normalized)) * (max - min);
}
