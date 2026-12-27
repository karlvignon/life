import {
  createMatchChanges,
  MatchSession,
} from "@/client/code/Lobby/Sessions/MatchSession";
import type { GameSession } from "@/client/code/Net/main";
import { emptySeats } from "@/shared/content/lobby";
import {
  matchSettingsOf,
  resolveLobbyConfig,
  type LobbyConfig,
} from "@/shared/content/lobbyConfig";
import type { MatchLayout } from "@/shared/content/matchLayout";
import type { PlayerId } from "@/shared/content/players";
import { playerIdOf } from "@/shared/content/roster";
import type {
  ClientMessageName,
  ClientMessages,
} from "@/shared/contracts/messages";
import { GameEngine } from "@/server/src/engine/engine";
import type { PlayerSeed } from "@/server/src/engine/player/player";
import type { MatchConfig } from "@/server/src/engine/rules";
import type { Command, StepResult } from "@/server/src/engine/types";
import { FixedTimestep } from "@/server/src/rooms/FixedTimestep";
import { syncLobby } from "@/server/src/rooms/sync/lobby.sync";
import { syncMatch } from "@/server/src/rooms/sync/match.sync";
import { MatchSchema } from "@/shared/schema/MatchSchema";
import type {
  GameCommand,
  ReplicationFrame,
  SessionWelcome,
} from "@/client/code/Net/main";

export interface LocalSessionOptions {
  /** Réglages du lobby : la carte, l'effectif. Les défauts sinon. */
  readonly config?: Partial<LobbyConfig>;
  /**
   * Réglages du moteur par-dessus ceux du lobby : vitesse, main de départ,
   * saisons. Ni la carte ni l'effectif, que le lobby décide.
   */
  readonly match?: Omit<MatchConfig, "map" | "roster" | "extraBehaviors">;
  /**
   * Ce qu'un joueur apporte à la partie, par identifiant : sa main, les
   * cartes qu'il a créées avant, sa stamina. En ligne, la room le tient de
   * son compte.
   */
  readonly seeds?: Readonly<
    Record<PlayerId, Omit<PlayerSeed, "teamId" | "label">>
  >;
  /**
   * Fixtures de départ : le spawn de chaque joueur et les sacred-trees. En
   * ligne, la room fait tirer leurs cases ; ici le test les choisit. Absent :
   * la carte commence vide.
   */
  readonly layout?: MatchLayout;
}

/**
 * Partie locale : le moteur tourne dans le même processus que le client,
 * sans room ni réseau. Tout le reste est le chemin d'une partie en ligne :
 * le moteur avance, `syncMatch` recopie son état dans le Schema, et la
 * session du client (`MatchSession`) y lit ses trames.
 *
 * Le joueur local incarne tout l'effectif (`player-1`, `player-2`, …, dans
 * l'ordre des places) et peut régler la partie.
 */
export class LocalSession implements GameSession {
  readonly engine: GameEngine;
  /** Ce qu'un client recevrait de la room. */
  readonly schema = new MatchSchema();
  readonly welcome: SessionWelcome;
  readonly playerIds: ReadonlyArray<PlayerId>;
  /** Ce que le dernier pas a décidé. */
  lastStep: StepResult | null = null;
  private readonly timestep = new FixedTimestep();
  private readonly changes = createMatchChanges();
  private readonly inner: MatchSession;
  private queue: Command[] = [];
  /** Joueur au nom duquel part la commande en cours d'envoi. */
  private sender: PlayerId;
  private cardRequests = 0;

  constructor({
    config: requested,
    match = {},
    seeds = {},
    layout,
  }: LocalSessionOptions = {}) {
    const config = resolveLobbyConfig(requested);
    this.engine = new GameEngine({ ...matchSettingsOf(config), ...match });
    const seats = emptySeats(config).map((seat, index) => ({
      ...seat,
      playerId: playerIdOf(index + 1),
      occupied: true,
      connected: true,
      host: index === 0,
    }));
    for (const seat of seats) {
      this.engine.addPlayer(seat.playerId, {
        ...seeds[seat.playerId],
        teamId: seat.teamId,
        label: seat.label,
      });
    }
    if (layout) this.engine.placeFixtures(layout);
    this.playerIds = seats.map((seat) => seat.playerId);
    this.sender = this.playerIds[0]!;
    syncLobby({ phase: "playing", config, seats }, this.schema);
    syncMatch(this.engine.state, this.schema);

    this.inner = new MatchSession(
      {
        state: this.schema,
        send: (type, payload) => this.receive(type, payload),
        leave: () => undefined,
      },
      this.sender,
      this.changes,
    );
    const { simulation, season, gameData, cardRules } = match;
    this.welcome = {
      ...this.inner.welcome,
      rules: {
        ...this.inner.welcome.rules,
        // Ce que le lobby ne dit pas : le client le tient des mêmes réglages.
        // Sa main, elle, lui arrive avec l'état de la partie.
        ...(simulation && { simulation }),
        ...(season && { season }),
        ...(gameData && { gameData }),
        ...(cardRules && { cardRules }),
      },
      controlledPlayers: this.playerIds,
    };
  }

  get tickMs(): number {
    return this.timestep.tickMs;
  }

  /** Le temps écoulé ne décide que du nombre de pas du moteur. */
  advance(elapsedMs: number): void {
    for (let due = this.timestep.advance(elapsedMs); due > 0; due -= 1) {
      this.step();
    }
  }

  /** Avance le moteur d'un pas, comme le fait la room. */
  step(): StepResult {
    const result = this.engine.step(this.tickMs, this.queue.splice(0));
    this.lastStep = result;
    syncMatch(this.engine.state, this.schema, result);
    for (const index of result.touchedCells) {
      this.changes.cells.add(String(index));
    }
    for (const index of result.touchedSpores) {
      this.changes.spores.add(String(index));
    }
    for (const index of result.touchedPickups) {
      this.changes.pickups.add(String(index));
    }
    for (const id of result.touchedModifiers) {
      this.changes.modifiers.add(String(id));
    }
    this.inner.stateChanged();
    for (const { commandId, code } of result.rejections) {
      this.inner.receive("commandRejected", { commandId, code });
    }
    for (const { type, payload } of result.events) {
      this.inner.receive(type, payload);
    }
    return result;
  }

  drainFrames(): ReplicationFrame[] {
    return this.inner.drainFrames();
  }

  send(command: GameCommand): void {
    this.sender = "playerId" in command ? command.playerId : this.playerIds[0]!;
    this.inner.send(command);
  }

  close(): void {}

  /** Ce que la room fait d'un message : une commande en file, sous son auteur. */
  private receive<TName extends ClientMessageName>(
    type: TName,
    payload: ClientMessages[TName],
  ): void;
  private receive(
    ...[type, payload]: {
      [TName in ClientMessageName]: [TName, ClientMessages[TName]];
    }[ClientMessageName]
  ): void {
    const playerId = this.sender;
    switch (type) {
      case "takeSeat":
      case "startMatch":
        return;
      case "createCard":
        this.cardRequests += 1;
        this.queue.push({
          type,
          playerId,
          cardId: `custom:${this.cardRequests}`,
          label: `Custom ${this.cardRequests}`,
          ...payload,
        });
        return;
      case "playCard":
        this.queue.push({ type, playerId, ...payload });
        return;
      case "discardCard":
        this.queue.push({ type, playerId, ...payload });
        return;
      case "setWaypoint":
        this.queue.push({ type, playerId, ...payload });
        return;
      case "clearMap":
        this.queue.push({ type, playerId, ...payload });
        return;
      case "setSpeed":
        this.queue.push({ type, playerId, ...payload });
        return;
      case "giveCard":
        this.queue.push({ type, playerId, ...payload });
        return;
      case "removeCard":
        this.queue.push({ type, playerId, ...payload });
        return;
      case "setCardRules":
        this.queue.push({ type, playerId, ...payload });
        return;
      case "setWeatherOverride":
        this.queue.push({ type, playerId, ...payload });
        return;
    }
  }
}
