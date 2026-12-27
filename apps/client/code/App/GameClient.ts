import { GameRuntime } from "../Core/Runtime/GameRuntime";
import { SessionRequestsResource } from "../Core/Runtime/ClientResources";
import type { GamePlatform } from "../Core/Runtime/Platform";
import { drainCommands, receiveFrames } from "../Net/main";
import { type GameConfig, withGameRules } from "./GameConfig";
import { registerClient } from "./registerClient";
import type { GameSession } from "../Net/main";

/**
 * Un client de la partie, sans affichage : un monde qui réplique celui de
 * l'autorité, les entrées du joueur local, et la session qui les relie.
 * `Game` y ajoute le rendu PixiJS ; un test s'en sert tel quel.
 */
export class GameClient {
  /** Configuration effective : celle du client, sous les règles reçues. */
  readonly config: GameConfig;

  constructor(
    platform: GamePlatform,
    config: GameConfig,
    private readonly session: GameSession,
    /** Runtime du client ; un test passe le sien pour l'observer. */
    readonly runtime = new GameRuntime(),
  ) {
    const { rules, controlledPlayers } = session.welcome;
    this.config = { ...withGameRules(config, rules), controlledPlayers };
    registerClient(this.runtime, platform, this.config);
  }

  /**
   * Une frame du client : les trames arrivées s'appliquent, la frame tourne,
   * puis ce que le joueur a demandé part vers l'autorité.
   */
  frame(elapsedMs: number): void {
    this.session.advance(elapsedMs);
    receiveFrames(this.runtime.world, this.session.drainFrames());
    this.runtime.tick(elapsedMs);
    for (const command of drainCommands(this.runtime.world)) {
      this.session.send(command);
    }
  }

  /** Le joueur a demandé à quitter la partie. */
  get leaveRequested(): boolean {
    return this.runtime.world.resources.get(SessionRequestsResource).leave;
  }

  destroy(): void {
    try {
      this.runtime.destroy();
    } finally {
      // Même si le jeu s'arrête mal : la session rend sa place dans la salle.
      this.session.close();
    }
  }
}
