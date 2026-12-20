import type { Application, Ticker } from "pixi.js";
import { PixiPlatform } from "../Core/Infrastructure/PixiPlatform";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import type { GameConfig } from "./GameConfig";
import { registerGameFeatures } from "./registerGameFeatures";

export type { GameConfig } from "./GameConfig";

/** Relie une Application PixiJS au runtime ECS : une frame par tick. */
export class Game {
  readonly runtime = new GameRuntime();
  private readonly platform: PixiPlatform;
  private readonly onTick = (ticker: Ticker): void => {
    this.runtime.tick(ticker.deltaMS);
  };

  constructor(
    private readonly app: Application,
    config: GameConfig = {},
  ) {
    this.platform = new PixiPlatform(app);
    registerGameFeatures(this.runtime, this.platform, config);
    this.app.ticker.add(this.onTick);
  }

  destroy(): void {
    this.app.ticker.remove(this.onTick);
    this.app.ticker.stop();
    this.runtime.destroy();
    this.platform.destroy();
  }
}
