import { GameClient } from "@/client/code/App/GameClient";
import type { GameConfig } from "@/client/code/App/GameConfig";
import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import type { GameSession } from "@/client/code/Net/main";
import { DomPlatform } from "../Core/Infrastructure/DomPlatform";
import { ThreeStage } from "../Core/view";
import type { BehaviorIconMarkup } from "../Map/view";
import { registerGamePresentation } from "./registerGamePresentation";
import type { GameUi } from "./Types/GameUi.type";

export type { GameConfig } from "@/client/code/App/GameConfig";
export type { GameUi } from "./Types/GameUi.type";

export interface GameOptions {
  /** Le joueur a demandé à quitter la partie. */
  readonly onLeave?: () => void;
  /**
   * Une frame a levé une erreur : le jeu ne tourne plus. Sans cette option,
   * l'erreur remonte au navigateur.
   */
  readonly onCrash?: (error: unknown) => void;
  /** Dessin des icônes des comportements, que la scène pose sur les plantes. */
  readonly behaviorIcons?: BehaviorIconMarkup;
}

/**
 * Une frame plus longue que ça est un onglet qui revient d'arrière-plan :
 * on ne rejoue pas le temps perdu d'un coup.
 */
const MAX_FRAME_MS = 100;
/** Part de la dernière frame dans la moyenne des images par seconde. */
const FPS_SMOOTHING = 0.1;

/**
 * Relie une scène Three.js à un client de la partie : une frame par
 * rafraîchissement de l'écran. La session le relie à l'autorité, sur le
 * serveur. La scène naît et meurt avec la partie ; `host`, l'élément où
 * elle se dessine, appartient à qui construit le jeu.
 */
export class Game {
  private readonly platform: DomPlatform;
  private readonly stage: ThreeStage;
  private readonly client: GameClient;
  private readonly resizeObserver: ResizeObserver;
  /** Ce que l'interface de la partie lit et peut demander. */
  readonly ui: GameUi;
  private frameRequest: number | null = null;
  private lastFrameAtMs: number | null = null;

  private readonly onFrame = (nowMs: number): void => {
    this.frameRequest = requestAnimationFrame(this.onFrame);
    const elapsedMs = Math.min(
      nowMs - (this.lastFrameAtMs ?? nowMs),
      MAX_FRAME_MS,
    );
    this.lastFrameAtMs = nowMs;
    if (elapsedMs > 0) {
      this.platform.fps +=
        (1000 / elapsedMs - this.platform.fps) * FPS_SMOOTHING;
    }
    try {
      this.client.frame(elapsedMs);
      this.stage.render();
    } catch (error) {
      // Une frame qui lève lèverait à chaque rafraîchissement : l'écran
      // resterait figé et le joueur ne pourrait plus quitter la partie.
      this.stopFrames();
      if (!this.options.onCrash) throw error;
      this.options.onCrash(error);
      return;
    }
    if (this.client.leaveRequested) this.options.onLeave?.();
  };

  constructor(
    host: HTMLElement,
    config: GameConfig,
    session: GameSession,
    private readonly options: GameOptions = {},
  ) {
    this.platform = new DomPlatform(host);
    this.stage = new ThreeStage(host);
    this.client = new GameClient(this.platform, config, session);
    this.ui = registerGamePresentation(
      this.runtime,
      this.stage,
      this.platform.ui,
      this.client.config,
      this.options.behaviorIcons,
    );
    this.resizeObserver = new ResizeObserver(() =>
      this.stage.resize(host.clientWidth, host.clientHeight),
    );
    this.resizeObserver.observe(host);
    this.frameRequest = requestAnimationFrame(this.onFrame);
  }

  get runtime(): GameRuntime {
    return this.client.runtime;
  }

  destroy(): void {
    this.stopFrames();
    this.resizeObserver.disconnect();
    try {
      this.client.destroy();
    } finally {
      this.platform.destroy();
      this.stage.destroy();
    }
  }

  private stopFrames(): void {
    if (this.frameRequest !== null) cancelAnimationFrame(this.frameRequest);
    this.frameRequest = null;
  }
}
