import type { WeatherTransition } from "@/shared/contracts/Weather";
import { defineResource } from "../ECS/ComponentType";

/**
 * Position courante dans le calendrier des saisons.
 * Propriétaire et seul écrivain : Season (`season.progress`).
 */
export interface SeasonState {
  transition: Readonly<WeatherTransition>;
}

export const SeasonStateResource =
  defineResource<SeasonState>("core.season-state");
