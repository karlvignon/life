import type { EventBus } from "../../Core/Infrastructure/EventBus";
import type { GameEventMap } from "../../Core/Types/GameEvents.type";
import { Weather } from "../Model/Weather";
import type { WeatherSnapshot } from "@/shared/contracts/Weather";

export class WeatherSystem {
  private readonly model = new Weather();
  private readonly unsubscribeSeasonProgressed: () => void;
  private readonly unsubscribeWeatherOverride: () => void;

  constructor(private readonly gameEventBus: EventBus) {
    this.unsubscribeSeasonProgressed = this.gameEventBus.on<
      GameEventMap["game:season-progressed"]
    >("game:season-progressed", (transition) => {
      this.model.updateFromSeason(transition);
      this.emitWeatherChanged();
    });
    this.unsubscribeWeatherOverride = this.gameEventBus.on<
      GameEventMap["dev:weather-override-changed"]
    >("dev:weather-override-changed", (override) => {
      if (override.enabled) {
        this.model.setOverride(override);
      } else {
        this.model.clearOverride();
      }

      this.emitWeatherChanged();
    });
  }

  getSnapshot(): Readonly<WeatherSnapshot> {
    return this.model.getSnapshot();
  }

  destroy(): void {
    this.unsubscribeSeasonProgressed();
    this.unsubscribeWeatherOverride();
  }

  private emitWeatherChanged(): void {
    this.gameEventBus.emit<GameEventMap["game:weather-changed"]>(
      "game:weather-changed",
      this.model.getSnapshot(),
    );
  }
}
