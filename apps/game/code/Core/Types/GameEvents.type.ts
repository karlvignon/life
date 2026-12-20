import type { Placeable } from "../../Cards/Model/Placeable";
import type {
  WeatherOverride,
  WeatherSnapshot,
  WeatherTransition,
} from "@/shared/contracts/Weather";

export interface GameSpeedSnapshot {
  speed: number;
  minSpeed: number;
  maxSpeed: number;
}

export type GameEventMap = {
  "game:speed-changed": GameSpeedSnapshot;
  "game:season-progressed": WeatherTransition;
  "game:weather-changed": WeatherSnapshot;
  "dev:speed-change-requested": { speed: number };
  "dev:weather-override-changed": WeatherOverride;
  "dev:card-stamina-cost-changed": { disabled: boolean };
  "dev:reproductibility-map-changed": { enabled: boolean };
  "dev:seed-range-map-changed": { enabled: boolean };
  "dev:team-colors-changed": { enabled: boolean };
  "game:placeable-selected": { placeable: Placeable | null };
};
