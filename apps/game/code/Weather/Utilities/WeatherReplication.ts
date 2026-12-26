import type {
  WeatherOverride,
  WeatherSnapshot,
} from "@/server/src/content/weather";
import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import type { World } from "../../Core/ECS/World";
import { WeatherOverrideResource } from "../Resources/WeatherOverride.resource";

/**
 * Ce qui se réplique de la météo : celle qui s'applique, et l'override en
 * vigueur. La météo saisonnière masquée par un override reste chez
 * l'autorité : une réplique n'en a pas l'usage.
 */
export interface WeatherReplica {
  readonly snapshot: Readonly<WeatherSnapshot>;
  readonly override: Readonly<WeatherOverride> | null;
}

/**
 * Aligne la météo d'une réplique. Le snapshot n'est remplacé que s'il
 * change : comparer sa référence suffit toujours pour savoir s'il faut
 * redessiner.
 */
export function applyWeather(
  world: World,
  { snapshot, override }: WeatherReplica,
): void {
  const current = world.resources.get(WeatherSnapshotResource);
  if (
    current.cycle !== snapshot.cycle ||
    current.season !== snapshot.season ||
    current.windStrength !== snapshot.windStrength ||
    current.degrees !== snapshot.degrees
  ) {
    world.resources.set(
      WeatherSnapshotResource,
      Object.freeze({
        cycle: snapshot.cycle,
        season: snapshot.season,
        windStrength: snapshot.windStrength,
        degrees: snapshot.degrees,
      }),
    );
  }
  const state = world.resources.get(WeatherOverrideResource);
  const previous = state.value;
  if (override === null) {
    state.value = null;
  } else if (
    previous === null ||
    previous.enabled !== override.enabled ||
    previous.windStrength !== override.windStrength ||
    previous.degrees !== override.degrees
  ) {
    state.value = Object.freeze({
      enabled: override.enabled,
      windStrength: override.windStrength,
      degrees: override.degrees,
    });
  }
}
