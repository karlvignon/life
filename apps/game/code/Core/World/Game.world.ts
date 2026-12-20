import type { Application, Ticker } from "pixi.js";
import type { GameStateComponent } from "../Components/GameState.component";
import type { GameConfig } from "../Runtime/GameConfig";
import { GameRuntime } from "../Runtime/GameRuntime";
import { GameStateResource } from "../Runtime/RuntimeResources";
import { registerGameFeatures } from "../Runtime/registerGameFeatures";

export type { GameConfig } from "../Runtime/GameConfig";

/** Façade de compatibilité; l'état et l'ordre appartiennent au runtime ECS. */
export class GameWorld {
  readonly runtime = new GameRuntime();
  private readonly onTick = (ticker: Ticker): void => {
    this.runtime.tick(ticker.deltaMS);
  };

  constructor(
    private readonly app: Application,
    config: GameConfig,
  ) {
    registerGameFeatures(this.runtime, app, config);
    this.app.ticker.add(this.onTick);
  }

  get gameData(): GameStateComponent {
    return this.runtime.world.resources.get(GameStateResource);
  }

  destroy(): void {
    this.app.ticker.remove(this.onTick);
    this.app.ticker.stop();
    this.runtime.destroy();
  }
}
