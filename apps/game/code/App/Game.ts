import type { Application, Ticker } from "pixi.js";
import { PixiPlatform } from "../Core/Infrastructure/PixiPlatform";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { GameClient } from "@/client/code/App/GameClient";
import type { GameConfig } from "@/client/code/App/GameConfig";
import { registerGamePresentation } from "./registerGamePresentation";
import type { GameSession } from "@/client/code/Net/main";

export type { GameConfig } from "@/client/code/App/GameConfig";

export interface GameOptions {
  /** Le joueur a demandé à quitter la partie. */
  readonly onLeave?: () => void;
  /**
   * Une frame a levé une erreur : le jeu ne tourne plus. Sans cette option,
   * l'erreur remonte au ticker.
   */
  readonly onCrash?: (error: unknown) => void;
}

/**
 * Relie une Application PixiJS à un client de la partie : une frame par
 * tick. La session le relie à l'autorité, sur le serveur. L'application
 * appartient à qui construit le jeu : il la lui rend en l'état à sa
 * destruction.
 */
export class Game {
  private readonly platform: PixiPlatform;
  private readonly client: GameClient;
  private readonly onTick = (ticker: Ticker): void => {
    try {
      this.client.frame(ticker.deltaMS);
    } catch (error) {
      // Une frame qui lève lèverait à chaque tick, avant le rendu : l'écran
      // resterait figé et le joueur ne pourrait plus quitter la partie.
      this.app.ticker.remove(this.onTick);
      if (!this.options.onCrash) throw error;
      this.options.onCrash(error);
      return;
    }
    if (this.client.leaveRequested) this.options.onLeave?.();
  };

  constructor(
    private readonly app: Application,
    config: GameConfig,
    session: GameSession,
    private readonly options: GameOptions = {},
  ) {
    this.platform = new PixiPlatform(app);
    this.client = new GameClient(this.platform, config, session);
    registerGamePresentation(this.runtime, app.stage, this.client.config);
    this.app.ticker.add(this.onTick);
  }

  get runtime(): GameRuntime {
    return this.client.runtime;
  }

  destroy(): void {
    this.app.ticker.remove(this.onTick);
    try {
      this.client.destroy();
    } finally {
      this.platform.destroy();
    }
  }
}
