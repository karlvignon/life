import { SeasonStateResource } from "../Core/Contracts/Season.contract";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  DEFAULT_SEASON_DURATION_IN_CYCLES,
  DEFAULT_SEASONS,
  type SeasonConfig,
} from "./constants";
import {
  SeasonCalendar,
  SeasonCalendarResource,
} from "./Resources/SeasonCalendar.resource";
import { SeasonProgressSystem } from "./Systems/SeasonProgress.system";

export function registerSeasonFeature(
  runtime: GameRuntime,
  config: SeasonConfig = {},
): void {
  const calendar = new SeasonCalendar(
    config.seasons ?? DEFAULT_SEASONS,
    config.seasonDurationInCycles ?? DEFAULT_SEASON_DURATION_IN_CYCLES,
  );
  runtime
    .addResource(SeasonCalendarResource, calendar)
    .addResource(SeasonStateResource, { transition: calendar.transitionAt(0) })
    .addSystem(new SeasonProgressSystem());
}

export { SeasonCalendar, SeasonCalendarResource };
export { SeasonProgressSystem };
export {
  DEFAULT_SEASON_DURATION_IN_CYCLES,
  DEFAULT_SEASONS,
} from "./constants";
export type { SeasonConfig } from "./constants";
