import { Application, Container } from "pixi.js";
import type { EventBus } from "../Infrastructure/EventBus";
import type { GameEventMap, GameSpeedSnapshot } from "../Types/GameEvents.type";
import { createTypedEventBus } from "../Infrastructure/TypedEventBus";
import type { DevUIEventMap } from "../Types/DevUI.type";
import { DevUIComponent } from "../Components/DevUI.component";
import { DevUIRenderer } from "../Rendering/DevUI.renderer";
import {
  MAX_OVERRIDE_DEGREES,
  MAX_OVERRIDE_WIND_STRENGTH,
  MIN_OVERRIDE_DEGREES,
  MIN_OVERRIDE_WIND_STRENGTH,
} from "../Types/DevUI.type";

export type { DevOptions } from "../Types/DevUI.type";

export class DevUISystem {
  private readonly app: Application;
  private readonly uiRoot: Container;
  private readonly model = new DevUIComponent();
  private readonly events = createTypedEventBus<DevUIEventMap>();
  private readonly view = new DevUIRenderer(this.events);
  private readonly unsubscribeWeatherChanged: () => void;
  private readonly unsubscribeSpeedChanged: () => void;

  constructor(
    app: Application,
    private readonly gameEventBus: EventBus,
    initialSpeed: Readonly<GameSpeedSnapshot>,
  ) {
    this.app = app;
    this.model.syncSpeed(initialSpeed);
    this.uiRoot = new Container();
    this.uiRoot.label = "devUiRoot";
    this.uiRoot.eventMode = "passive";
    this.uiRoot.addChild(this.view);
    this.app.stage.addChild(this.uiRoot);

    this.bindEvents();
    this.unsubscribeWeatherChanged = this.gameEventBus.on<
      GameEventMap["game:weather-changed"]
    >("game:weather-changed", (snapshot) => {
      this.model.syncWeather(snapshot);
    });
    this.unsubscribeSpeedChanged = this.gameEventBus.on<
      GameEventMap["game:speed-changed"]
    >("game:speed-changed", (snapshot) => {
      this.model.syncSpeed(snapshot);
      this.view.syncFromModel(this.model);
    });
  }

  update(): void {
    this.model.setFps(this.app.ticker.FPS);
  }

  render(): void {
    this.view.syncFromModel(this.model);
  }

  recordRenderTime(renderTimeMs: number): void {
    this.model.addRenderTime(renderTimeMs);
  }

  getUiRoot(): Container {
    return this.uiRoot;
  }

  destroy(): void {
    this.unsubscribeWeatherChanged();
    this.unsubscribeSpeedChanged();
    this.events.destroy();
    this.view.destroy();
    this.uiRoot.destroy({ children: true });
    this.app.stage.removeChild(this.uiRoot);
  }

  private bindEvents(): void {
    this.events.on("speed:change", ({ normalized }) => {
      this.model.setSpeedFromNormalized(normalized);
      this.view.syncFromModel(this.model);
      this.gameEventBus.emit<GameEventMap["dev:speed-change-requested"]>(
        "dev:speed-change-requested",
        { speed: this.model.getSpeed() },
      );
    });
    this.events.on("card-stamina-cost:toggle", ({ disabled }) => {
      this.model.setCardStaminaCostsDisabled(disabled);
      this.view.syncFromModel(this.model);
      this.gameEventBus.emit<GameEventMap["dev:card-stamina-cost-changed"]>(
        "dev:card-stamina-cost-changed",
        { disabled },
      );
    });
    this.events.on("reproductibility-map:toggle", ({ enabled }) => {
      this.model.setReproductibilityMapEnabled(enabled);
      this.view.syncFromModel(this.model);
      this.gameEventBus.emit<GameEventMap["dev:reproductibility-map-changed"]>(
        "dev:reproductibility-map-changed",
        { enabled },
      );
    });
    this.events.on("seed-range-map:toggle", ({ enabled }) => {
      this.model.setSeedRangeMapEnabled(enabled);
      this.view.syncFromModel(this.model);
      this.gameEventBus.emit<GameEventMap["dev:seed-range-map-changed"]>(
        "dev:seed-range-map-changed",
        { enabled },
      );
    });
    this.events.on("team-colors:toggle", ({ enabled }) => {
      this.model.setTeamColorsEnabled(enabled);
      this.view.syncFromModel(this.model);
      this.gameEventBus.emit<GameEventMap["dev:team-colors-changed"]>(
        "dev:team-colors-changed",
        { enabled },
      );
    });
    this.events.on("weather-override:toggle", ({ enabled }) => {
      this.model.setWeatherOverrideEnabled(enabled);
      this.view.syncFromModel(this.model);
      this.emitWeatherOverrideChanged();
    });
    this.events.on("weather-override:wind-change", ({ windStrength }) => {
      this.model.setWindStrength(
        denormalize(
          windStrength,
          MIN_OVERRIDE_WIND_STRENGTH,
          MAX_OVERRIDE_WIND_STRENGTH,
        ),
      );
      this.view.syncFromModel(this.model);
      this.emitWeatherOverrideChanged();
    });
    this.events.on("weather-override:degrees-change", ({ degrees }) => {
      this.model.setDegrees(
        denormalize(degrees, MIN_OVERRIDE_DEGREES, MAX_OVERRIDE_DEGREES),
      );
      this.view.syncFromModel(this.model);
      this.emitWeatherOverrideChanged();
    });
  }

  private emitWeatherOverrideChanged(): void {
    this.gameEventBus.emit<GameEventMap["dev:weather-override-changed"]>(
      "dev:weather-override-changed",
      {
        enabled: this.model.isWeatherOverrideEnabled(),
        windStrength: this.model.getWindStrength(),
        degrees: this.model.getDegrees(),
      },
    );
  }
}

function denormalize(normalized: number, min: number, max: number): number {
  return min + Math.min(1, Math.max(0, normalized)) * (max - min);
}
