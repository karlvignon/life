import type { Application, Ticker } from "pixi.js";
import { PixiPlatform } from "../Core/Infrastructure/PixiPlatform";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import type { GameConfig } from "./GameConfig";
import { registerGamePresentation } from "./registerGamePresentation";
import { registerGameSimulation } from "./registerGameSimulation";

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
    registerGameSimulation(this.runtime, this.platform, config);
    registerGamePresentation(this.runtime, app.stage, config);
    this.app.ticker.add(this.onTick);
  }

  destroy(): void {
    this.app.ticker.remove(this.onTick);
    this.app.ticker.stop();
    this.runtime.destroy();
    this.platform.destroy();
  }
}
