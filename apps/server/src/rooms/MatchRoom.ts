import { randomUUID } from "node:crypto";
import { Room, validate, type Client } from "@colyseus/core";
import { StateView } from "@colyseus/schema";
import type { ErrorCode } from "@/shared/contracts/errors";
import type { CardSaveResult, ServerEvents } from "@/shared/contracts/events";
import { ClearMapDto } from "@/shared/contracts/messages/clearMap.message";
import { CreateCardDto } from "@/shared/contracts/messages/createCard.message";
import { DiscardCardDto } from "@/shared/contracts/messages/discardCard.message";
import { JoinMatchDto } from "@/shared/contracts/messages/joinMatch.message";
import { PlayCardDto } from "@/shared/contracts/messages/playCard.message";
import { GiveCardDto } from "@/shared/contracts/messages/giveCard.message";
import { RemoveCardDto } from "@/shared/contracts/messages/removeCard.message";
import { SetCardRulesDto } from "@/shared/contracts/messages/setCardRules.message";
import { SetSpeedDto } from "@/shared/contracts/messages/setSpeed.message";
import { SetWaypointDto } from "@/shared/contracts/messages/setWaypoint.message";
import { SetWeatherOverrideDto } from "@/shared/contracts/messages/setWeatherOverride.message";
import { StartMatchDto } from "@/shared/contracts/messages/startMatch.message";
import { TakeSeatDto } from "@/shared/contracts/messages/takeSeat.message";
import { RECONNECTION_SECONDS } from "@/shared/contracts/rooms";
import {
  readyToStart,
  type LobbyPhase,
  type LobbyStatus,
} from "@/shared/content/lobby";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import { deckEntry, type Deck } from "@/shared/content/deck";
import {
  gridKindOf,
  seatCount,
  type LobbyConfig,
} from "@/shared/content/lobbyConfig";
import { GameEngine } from "../engine/engine";
import type { Command } from "../engine/types";
import { MatchSchema } from "@/shared/schema/MatchSchema";
import { loadAccountCards } from "../services/account/deck.service";
import type { Services } from "../services/services";
import { authenticated, type ClientAuth } from "./authenticated";
import { FixedTimestep } from "./FixedTimestep";
import type { LobbyPolicy } from "./lobby/LobbyPolicy";
import { Seats } from "./lobby/Seats";
import { syncLobby } from "./sync/lobby.sync";
import { syncMatch } from "./sync/match.sync";

type MatchClient = Client<{ auth: ClientAuth }>;

/** Une commande, avant que la room n'y inscrive son auteur. */
type Intent = Command extends infer TCommand
  ? TCommand extends Command
    ? Omit<TCommand, "playerId">
    : never
  : never;

/**
 * Une room de partie : elle attend ses joueurs, puis héberge leur partie.
 *
 * Elle ne contient aucune règle de jeu. Elle tient les places, met en file
 * ce que les joueurs demandent, fait avancer le moteur au rythme de son pas,
 * recopie son état dans le Schema et envoie ses refus et ses événements.
 *
 * Tant qu'elle attend, un compte y entre s'il lui reste une place. Quand
 * toutes sont prises, son hôte, et lui seul, peut lancer la partie. Une fois
 * lancée, les places sont à leurs joueurs : le joueur d'un compte, c'est ce
 * compte, et lui seul peut y revenir.
 *
 * Au lancement, chaque joueur a son spawn posé et les sacred-trees sont en
 * place, là où la politique de la room le décide. Chaque joueur commence
 * avec le deck de son compte, lu à son entrée. Une carte qu'il crée en
 * partie ne vit que dans cette partie, sauf s'il demande à la garder : elle
 * l'est alors pour son compte après le pas qui l'a acceptée, sans que la
 * partie attende la base (R7).
 */
export abstract class MatchRoom extends Room<{
  state: MatchSchema;
  metadata: LobbyStatus;
  client: MatchClient;
}> {
  /** Ce que le serveur accorde à cette room. Voir `matchRoom`. */
  protected abstract readonly policy: LobbyPolicy;
  protected abstract readonly services: Services;

  state = new MatchSchema();
  private phase: LobbyPhase = "waiting";
  private config!: LobbyConfig;
  private seats!: Seats;
  private engine: GameEngine | null = null;
  /** Commandes reçues depuis le dernier pas, dans leur ordre d'arrivée. */
  private queue: Command[] = [];
  private readonly timestep = new FixedTimestep();
  /** Session du client de chaque compte présent. */
  private readonly sessions = new Map<string, string>();
  /** Deck de chaque compte assis, lu à son entrée. */
  private readonly decks = new Map<string, Deck>();
  /**
   * Numéro que portera la prochaine carte créée de chaque compte assis
   * (`Custom N`), à la suite de celles qu'il garde déjà. Une création en file
   * prend le sien avant que le moteur n'en décide, et le rend s'il ne lui
   * sert pas.
   */
  private readonly cardNumbers = new Map<string, number>();
  /**
   * Pour une carte de cette partie, la carte gardée dont elle est une
   * version : elle-même une fois gardée, celle dont elle a été copiée ou
   * modifiée sinon. Garder une nouvelle version remplace l'ancienne.
   */
  private readonly keptVersions = new Map<string, string>();
  /** Gardes en cours de chaque compte : elles passent l'une après l'autre. */
  private readonly keeping = new Map<string, Promise<void>>();

  messages = {
    takeSeat: validate(TakeSeatDto, async (client: MatchClient, dto) => {
      // Une fois la partie lancée, chacun garde son joueur.
      if (this.phase !== "waiting") return;
      const accountId = this.accountOf(client);
      if (accountId === null) return;
      if (this.seats.move(accountId, dto.seat) === null) return;
      await this.publish();
    }),
    startMatch: validate(StartMatchDto, async (client: MatchClient) => {
      // L'écran ne propose le lancement qu'à l'hôte, mais c'est ici qu'il se
      // décide : une demande d'un autre, ou trop tôt, reste sans effet.
      if (this.accountOf(client) !== this.seats.hostId) return;
      if (!readyToStart({ phase: this.phase, seats: this.seats.view })) return;
      await this.start();
    }),
    playCard: validate(PlayCardDto, (client: MatchClient, dto) => {
      this.submit(client, { type: "playCard", ...dto });
    }),
    createCard: validate(CreateCardDto, (client: MatchClient, dto) => {
      const accountId = this.accountOf(client);
      const number =
        accountId === null ? undefined : this.cardNumbers.get(accountId);
      if (accountId === null || number === undefined || !this.engine) {
        this.reject(client, dto.commandId, "PLAYER_NOT_FOUND");
        return;
      }
      this.cardNumbers.set(accountId, number + 1);
      this.submit(client, {
        type: "createCard",
        // Unique d'une partie à l'autre : la carte peut survivre à celle-ci.
        cardId: `custom:${randomUUID()}`,
        // Le moteur lui préfère le nom de la carte qu'elle remplace.
        label: customLabel(number),
        ...dto,
      });
    }),
    discardCard: validate(DiscardCardDto, (client: MatchClient, dto) => {
      this.submit(client, { type: "discardCard", ...dto });
    }),
    setWaypoint: validate(SetWaypointDto, (client: MatchClient, dto) => {
      this.submit(client, { type: "setWaypoint", ...dto });
    }),
    clearMap: validate(ClearMapDto, (client: MatchClient, dto) => {
      this.submitTuning(client, { type: "clearMap", ...dto });
    }),
    setSpeed: validate(SetSpeedDto, (client: MatchClient, dto) => {
      this.submitTuning(client, { type: "setSpeed", ...dto });
    }),
    setCardRules: validate(SetCardRulesDto, (client: MatchClient, dto) => {
      this.submitTuning(client, { type: "setCardRules", ...dto });
    }),
    giveCard: validate(GiveCardDto, (client: MatchClient, dto) => {
      this.submitTuning(client, { type: "giveCard", ...dto });
    }),
    removeCard: validate(RemoveCardDto, (client: MatchClient, dto) => {
      this.submitTuning(client, { type: "removeCard", ...dto });
    }),
    setWeatherOverride: validate(
      SetWeatherOverrideDto,
      (client: MatchClient, dto) => {
        this.submitTuning(client, { type: "setWeatherOverride", ...dto });
      },
    ),
  };

  async onCreate(options: unknown): Promise<void> {
    const requested = JoinMatchDto.safeParse(options ?? {});
    this.config = this.policy.resolve(
      requested.success ? requested.data.config : undefined,
    );
    this.seats = new Seats(this.config);
    // Colyseus ferme la room aux recherches dès que toutes les places sont
    // prises, et la rouvre si un joueur repart.
    this.maxClients = seatCount(this.config);
    await this.publish();
  }

  async onJoin(client: MatchClient, options?: unknown): Promise<void> {
    const { accountId } = client.auth!;
    const requested = JoinMatchDto.safeParse(options ?? {});
    if (!requested.success) throw new Error("malformed join options");
    // Hors du pas : la partie n'attend jamais la base (R7).
    const [account, cards] = await Promise.all([
      this.services.accounts.findById(accountId),
      loadAccountCards(this.services, accountId),
    ]);
    if (!account) throw new Error("this account no longer exists");
    // Un compte, un joueur : sa seconde connexion n'a pas de place.
    if (this.sessions.has(accountId)) {
      throw new Error("this account is already in the room");
    }

    if (this.phase === "waiting") {
      const seat = this.seats.take(
        accountId,
        account.displayName,
        requested.data.seat,
      );
      if (seat === null) throw new Error("this seat is not free");
      this.decks.set(accountId, cards.deck);
      this.cardNumbers.set(accountId, cards.created.length + 1);
      for (const { id } of cards.created) this.keptVersions.set(id, id);
    } else if (this.seats.seatOf(accountId) === null) {
      // Les places d'une partie lancée sont à leurs joueurs.
      throw new Error("this game has started without this account");
    } else {
      this.seats.setConnected(accountId, true);
    }

    this.sessions.set(accountId, client.sessionId);
    // Ce que ce client est seul à voir : sa main, dès qu'il a un joueur.
    client.view = new StateView();
    this.reveal(client);
    await this.publish();
  }

  /** Connexion perdue sans que le joueur l'ait demandé. */
  async onDrop(client: MatchClient): Promise<void> {
    // En attente, sa place est rendue (`onLeave` suit). En partie, sa
    // session lui est gardée le temps qu'il revienne.
    if (this.phase !== "playing") return;
    // Un client refusé à l'entrée passe aussi par ici : il n'a rien à garder.
    const accountId = this.accountOf(client);
    if (accountId === null) return;
    try {
      this.allowReconnection(client, RECONNECTION_SECONDS);
    } catch {
      // La room se ferme : personne ne reviendra.
      return;
    }
    this.seats.setConnected(accountId, false);
    await this.publish();
  }

  async onReconnect(client: MatchClient): Promise<void> {
    const accountId = this.accountOf(client);
    if (accountId === null) return;
    this.seats.setConnected(accountId, true);
    await this.publish();
  }

  /** Départ définitif : voulu, ou reconnexion jamais venue. */
  async onLeave(client: MatchClient): Promise<void> {
    const accountId = this.accountOf(client);
    if (accountId === null) return;
    this.sessions.delete(accountId);
    // En partie son joueur reste le sien : il le retrouvera en revenant.
    if (this.phase === "playing") {
      this.seats.setConnected(accountId, false);
    } else {
      this.seats.release(accountId);
      this.decks.delete(accountId);
      this.cardNumbers.delete(accountId);
    }
    await this.publish();
  }

  /** Lance la partie pour toute la room, d'un seul coup. */
  private async start(): Promise<void> {
    const engine = new GameEngine(this.policy.matchConfigFor(this.config));
    const gridKind = gridKindOf(this.config);
    for (const seat of this.seats.view) {
      const deck = this.decks.get(seat.playerId);
      // De son deck, la partie ne reçoit que ce qui se joue sur sa grille.
      const entry = deck && deckEntry(deck, gridKind);
      engine.addPlayer(seat.playerId, {
        teamId: seat.teamId,
        label: seat.label,
        hand: entry?.hand,
        cards: entry?.cards,
      });
    }
    // Chacun part d'un spawn déjà posé, et les sacred-trees sont en place.
    engine.placeFixtures(
      this.policy.layoutFor(
        this.config,
        this.seats.view.map(({ playerId }) => playerId),
      ),
    );
    this.engine = engine;
    this.phase = "playing";
    syncMatch(engine.state, this.state);
    for (const client of this.clients) this.reveal(client);
    await this.publish();
    this.setTimestep((elapsedMs) => this.tick(elapsedMs), this.timestep.tickMs);
  }

  /** Le temps écoulé ne décide que du nombre de pas du moteur. */
  private tick(elapsedMs: number): void {
    const { engine } = this;
    if (!engine) return;
    for (let due = this.timestep.advance(elapsedMs); due > 0; due -= 1) {
      const commands = this.queue.splice(0);
      const result = engine.step(this.timestep.tickMs, commands);
      syncMatch(engine.state, this.state, result);
      this.keepCreatedCards(engine, commands);
      for (const { playerId, commandId, code } of result.rejections) {
        this.sendTo(playerId, "commandRejected", { commandId, code });
      }
      for (const { playerId, type, payload } of result.events) {
        if (playerId === null) this.broadcast(type, payload);
        else this.sendTo(playerId, type, payload);
      }
    }
  }

  /**
   * Après le pas : suit les cartes qu'il vient de créer, et garde pour leur
   * compte celles que leur auteur a demandé de garder.
   */
  private keepCreatedCards(
    engine: GameEngine,
    commands: ReadonlyArray<Command>,
  ): void {
    for (const command of commands) {
      if (command.type !== "createCard") continue;
      const { playerId, cardId, editedCardId, save } = command;
      const created = engine.state.cards.created.find(
        ({ id }) => id === cardId,
      );
      // Refusée, ou nommée d'après la carte qu'elle remplace : son numéro
      // n'a pas servi.
      if (created?.label !== command.label) this.giveNumberBack(command);
      if (!created) continue;
      const origin =
        editedCardId === undefined
          ? undefined
          : this.keptVersions.get(editedCardId);
      if (origin !== undefined) this.keptVersions.set(cardId, origin);
      if (save === true) this.keep(playerId, created);
    }
  }

  /** Le numéro pris par cette création, si aucune autre n'a suivi. */
  private giveNumberBack(
    command: Extract<Command, { type: "createCard" }>,
  ): void {
    const next = this.cardNumbers.get(command.playerId);
    if (next !== undefined && command.label === customLabel(next - 1)) {
      this.cardNumbers.set(command.playerId, next - 1);
    }
  }

  /**
   * Garde cette carte pour le compte de son auteur et le lui dit : son dessin
   * vaut pour la grille de cette partie. Sans
   * attendre : une base lente ou en panne ne retient pas la partie. Dans
   * tous les cas la carte reste jouable dans cette partie.
   */
  private keep(accountId: string, card: CustomCardDraft): void {
    const told = (result: CardSaveResult) =>
      this.sendTo(accountId, "cardSaved", { cardId: card.id, result });
    const kept = (this.keeping.get(accountId) ?? Promise.resolve())
      // La version gardée se lit à son tour : la garde d'avant l'a peut-être
      // fixée.
      .then(() =>
        this.services.collection.save(
          accountId,
          card,
          gridKindOf(this.config),
          this.keptVersions.get(card.id),
        ),
      )
      .then(
        (keptId) => {
          if (keptId !== null) this.keptVersions.set(card.id, keptId);
          told(keptId !== null ? "saved" : "full");
        },
        (error: unknown) => {
          console.error(`created card ${card.id} was not kept`, error);
          told("unavailable");
        },
      );
    this.keeping.set(accountId, kept);
  }

  /** Met en file ce qu'un joueur demande ; le prochain pas en décide (R1). */
  private submit(client: MatchClient, intent: Intent): void {
    const playerId = this.accountOf(client);
    if (playerId === null || !this.engine) {
      // Aucune partie ne tourne, ou ce client n'y a pas de joueur.
      this.reject(client, intent.commandId, "PLAYER_NOT_FOUND");
      return;
    }
    this.queue.push({ ...intent, playerId } as Command);
  }

  /** Une commande de réglage : un serveur de développement seulement. */
  private submitTuning(client: MatchClient, intent: Intent): void {
    if (this.policy.devCommands) this.submit(client, intent);
    else this.reject(client, intent.commandId, "NOT_ALLOWED");
  }

  private reject(
    client: MatchClient,
    commandId: string,
    code: ErrorCode,
  ): void {
    client.send("commandRejected", {
      commandId,
      code,
    } satisfies ServerEvents["commandRejected"]);
  }

  private sendTo<TName extends keyof ServerEvents>(
    playerId: string,
    type: TName,
    payload: ServerEvents[TName],
  ): void {
    const sessionId = this.sessions.get(playerId);
    if (sessionId !== undefined) {
      this.clients.getById(sessionId)?.send(type, payload);
    }
  }

  /**
   * Compte de ce client, s'il est bien celui que la room connaît pour ce
   * compte ; `null` pour un client refusé à l'entrée. Seul endroit où un
   * identifiant de session se compare : il ne sort pas de la room (R9).
   */
  private accountOf(client: MatchClient): string | null {
    const accountId = client.auth?.accountId;
    if (accountId === undefined) return null;
    return this.sessions.get(accountId) === client.sessionId ? accountId : null;
  }

  /** Montre à ce client ce qui n'est qu'à lui : la main de son joueur (R6). */
  private reveal(client: MatchClient): void {
    const accountId = this.accountOf(client);
    const player =
      accountId === null ? undefined : this.state.players.get(accountId);
    if (player && client.view) client.view.add(player);
  }

  /** Met à jour ce que voient les clients de la room, et la liste des lobbies. */
  private async publish(): Promise<void> {
    const status: LobbyStatus = {
      phase: this.phase,
      config: this.config,
      seats: this.seats.view,
    };
    syncLobby(status, this.state);
    await this.setMetadata(status);
  }
}

/** Nom d'une carte créée en partie, par son numéro pour son compte. */
function customLabel(number: number): string {
  return `Custom ${number}`;
}

/**
 * La room de partie d'un serveur qui applique cette politique. Elle n'ouvre
 * qu'aux comptes que ces services reconnaissent.
 */
export function matchRoom(policy: LobbyPolicy, services: Services) {
  return authenticated(
    class extends MatchRoom {
      protected readonly policy = policy;
      protected readonly services = services;
    },
    services.auth,
  );
}
