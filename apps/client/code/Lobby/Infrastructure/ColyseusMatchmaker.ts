import { Client, MatchMakeError, ServerError, type Room } from "@colyseus/sdk";
import {
  AUTH_ERROR,
  readAuthErrorCode,
  type AccountDto,
  type SignedInDto,
} from "@/shared/contracts/account";
import {
  COLLECTION_ERROR,
  type CollectionDto,
  type CollectionErrorCode,
} from "@/shared/contracts/collection";
import type { ServerEventName } from "@/shared/contracts/events";
import type { JoinMatchDto } from "@/shared/contracts/messages/joinMatch.message";
import { MATCH_LIST_ROOM, MATCH_ROOM } from "@/shared/contracts/rooms";
import type {
  LobbyPhase,
  LobbyStatus,
  LobbyView,
} from "@/shared/content/lobby";
import type { PlayerId } from "@/shared/content/players";
import type { MatchSchema } from "@/shared/schema/MatchSchema";
import type { AccountOutcome, Accounts } from "../../Account/main";
import type { CollectionOutcome, Collections } from "../../Deck/main";
import { lobbyConfigOf, type GameSession } from "../../Net/main";
import {
  createMatchChanges,
  MatchSession,
  type MatchChanges,
} from "../Sessions/MatchSession";
import type {
  LobbyDirectory,
  LobbyMembership,
  LobbySession,
  Matchmaker,
} from "../Types/Matchmaker.type";
import {
  memoryReconnectionStore,
  type ReconnectionStore,
} from "./ReconnectionStore";

/**
 * Tentatives de reconnexion que le SDK fait seul après une coupure, de plus
 * en plus espacées (un peu plus d'une seconde en tout). Au-delà la salle est
 * tenue pour perdue, et c'est le flux de l'application qui revient : il
 * retente par `resume`, puis revient à la liste des lobbies.
 */
const QUICK_RETRIES = 3;

/** Ce client auprès d'un serveur Colyseus : son compte, ses cartes, ses salles. */
export interface ColyseusConnection {
  readonly accounts: Accounts;
  /** Tout ce qu'il fait l'est sous le compte connecté par `accounts`. */
  readonly matchmaker: Matchmaker;
  /** Les cartes et le deck de ce même compte. */
  readonly collections: Collections;
}

/**
 * Comptes et matchmaking par le serveur Colyseus. C'est le seul fichier du
 * client qui connaît son SDK : tout le reste parle à des `Accounts` et à un
 * `Matchmaker`.
 *
 * Le SDK garde le jeton de connexion (dans le stockage du navigateur) et le
 * présente à chaque salle.
 */
export function connectColyseus(
  url: string,
  store: ReconnectionStore = memoryReconnectionStore(),
): ColyseusConnection {
  const client = new Client(url);
  // Le compte connecté : c'est sous lui que le matchmaker entre partout.
  const session: SignedIn = { accountId: null };
  return {
    accounts: colyseusAccounts(client, store, session),
    matchmaker: colyseusMatchmaker(client, store, session),
    collections: colyseusCollections(client),
  };
}

/** Le compte sous lequel ce client est connecté ; `null` s'il ne l'est pas. */
interface SignedIn {
  accountId: PlayerId | null;
}

function colyseusAccounts(
  client: Client,
  store: ReconnectionStore,
  session: SignedIn,
): Accounts {
  /** Un refus est une réponse ; un serveur injoignable reste une erreur. */
  const attempt = async (
    request: () => Promise<SignedInDto>,
  ): Promise<AccountOutcome> => {
    try {
      const account = (await request()).user;
      session.accountId = account.id;
      return { ok: true, account };
    } catch (error) {
      if (!answeredByServer(error)) throw error;
      return {
        ok: false,
        issue: readAuthErrorCode(error.message) ?? AUTH_ERROR.unavailable,
      };
    }
  };
  return {
    async restore() {
      session.accountId = null;
      if (!client.auth.token) return null;
      try {
        const account = (await client.auth.getUserData<AccountDto>()).user;
        session.accountId = account.id;
        return account;
      } catch (error) {
        if (!answeredByServer(error)) throw error;
        // Le serveur ne reconnaît plus ce jeton : il ne sert plus à rien.
        await client.auth.signOut();
        return null;
      }
    },
    register: ({ email, password, displayName }) =>
      attempt(() =>
        client.auth.registerWithEmailAndPassword<AccountDto>(email, password, {
          displayName,
        }),
      ),
    signIn: (email, password) =>
      attempt(() =>
        client.auth.signInWithEmailAndPassword<AccountDto>(email, password),
      ),
    async signOut() {
      // La place gardée était celle de ce compte.
      store.save(null);
      session.accountId = null;
      await client.auth.signOut();
    },
  };
}

/** Les routes `/collection*` du serveur, sous le jeton que garde le SDK. */
function colyseusCollections(client: Client): Collections {
  const codes: ReadonlyArray<string> = Object.values(COLLECTION_ERROR);
  const ask = async (
    request: () => Promise<{ data: unknown }>,
  ): Promise<CollectionOutcome> => {
    try {
      return { ok: true, collection: (await request()).data as CollectionDto };
    } catch (error) {
      // Le refus porte son code ; tout le reste est un serveur sans réponse.
      const code = answeredByServer(error) ? error.message : null;
      return {
        ok: false,
        issue:
          code !== null && codes.includes(code)
            ? (code as CollectionErrorCode)
            : COLLECTION_ERROR.unavailable,
      };
    }
  };
  return {
    load: () => ask(() => client.http.get("/collection")),
    saveDeck: (cardIds) =>
      ask(() => client.http.post("/collection/deck", { body: { cardIds } })),
    removeCard: (cardId) =>
      ask(() =>
        client.http.post("/collection/remove-card", { body: { cardId } }),
      ),
  };
}

function colyseusMatchmaker(
  client: Client,
  store: ReconnectionStore,
  session: SignedIn,
): Matchmaker {
  const enter = (room: Room): LobbySession => {
    if (session.accountId === null) {
      void room.leave();
      throw new Error("no account is signed in");
    }
    return new ColyseusLobbySession(
      room as unknown as Room<MatchSchema>,
      store,
      session.accountId,
    );
  };
  return {
    async resume() {
      const token = store.load();
      if (token === null) return null;
      try {
        return enter(await client.reconnect(token));
      } catch (error) {
        // Serveur injoignable : la place est peut-être encore gardée.
        if (!refusedByServer(error)) throw error;
        store.save(null);
        return null;
      }
    },
    async browse() {
      const directory = new ColyseusLobbyDirectory(
        await client.joinOrCreate(MATCH_LIST_ROOM, {
          filter: { name: MATCH_ROOM },
        }),
      );
      await directory.filled;
      return directory;
    },
    join: async (roomId, seat) =>
      enter(await client.joinById(roomId, { seat } satisfies JoinMatchDto)),
    create: async (config) =>
      enter(await client.create(MATCH_ROOM, { config } satisfies JoinMatchDto)),
  };
}

/** Le serveur a répondu à une requête HTTP, par un statut d'erreur. */
function answeredByServer(error: unknown): error is ServerError {
  return error instanceof ServerError && typeof error.code === "number";
}

/**
 * Le serveur a répondu non, par un code d'erreur. Un serveur injoignable
 * lève la même classe d'erreur, sans code numérique.
 */
function refusedByServer(error: unknown): boolean {
  return error instanceof MatchMakeError && typeof error.code === "number";
}

/** Une salle, telle que le `LobbyRoom` de Colyseus la décrit. */
interface RoomListing {
  readonly roomId: string;
  readonly metadata?: LobbyStatus;
}

/** La liste que diffuse le `LobbyRoom` : en entier, puis par différences. */
class ColyseusLobbyDirectory implements LobbyDirectory {
  /** Tenu quand la liste entière est arrivée. */
  readonly filled: Promise<void>;
  private readonly rooms = new Map<string, LobbyView>();
  private leaving = false;
  private closed = false;
  private changeListener: (() => void) | null = null;
  private closeListener: (() => void) | null = null;

  constructor(private readonly room: Room) {
    // Une liste perdue se redemande : rien à y reprendre.
    room.reconnection.enabled = false;
    this.filled = new Promise((resolve, reject) => {
      room.onMessage("rooms", (listings: RoomListing[]) => {
        this.rooms.clear();
        listings.forEach((listing) => this.put(listing));
        resolve();
        this.changeListener?.();
      });
      room.onLeave(() => {
        this.closed = true;
        reject(new Error("the lobby list was lost"));
        if (!this.leaving) this.closeListener?.();
      });
    });
    room.onMessage("+", ([, listing]: [string, RoomListing]) => {
      this.put(listing);
      this.changeListener?.();
    });
    room.onMessage("-", (roomId: string) => {
      this.rooms.delete(roomId);
      this.changeListener?.();
    });
  }

  get lobbies(): LobbyView[] {
    return [...this.rooms.values()];
  }

  onChange(listener: () => void): void {
    this.changeListener = listener;
  }

  onClose(listener: () => void): void {
    this.closeListener = listener;
    if (this.closed && !this.leaving) listener();
  }

  async leave(): Promise<void> {
    if (this.leaving) return;
    this.leaving = true;
    if (!this.closed) await this.room.leave();
  }

  private put({ roomId, metadata }: RoomListing): void {
    if (metadata) this.rooms.set(roomId, { roomId, ...metadata });
  }
}

/** Faits ponctuels que le serveur envoie à une room de partie. */
const SERVER_EVENTS: ReadonlyArray<ServerEventName> = [
  "commandRejected",
  "cardPlayed",
  "cardCreated",
  "cardSaved",
  "lootPicked",
  "mapCleared",
];

/** Un changement décodé par le SDK : où, et sur quelle entrée. */
interface DecodedChange {
  readonly ref: object;
  readonly dynamicIndex?: number | string;
  readonly value: unknown;
}

class ColyseusLobbySession implements LobbySession {
  membership: LobbyMembership | null = null;
  /** Ce qui est affiché de la salle : pour ne republier que ce qui change. */
  private shown = "";
  private game: MatchSession | null = null;
  /** Ce que l'état reçu a changé depuis la dernière trame de la partie. */
  private readonly changes: MatchChanges = createMatchChanges();
  /** Case de chaque cellule reçue : un changement de champ ne la dit pas. */
  private readonly cellKeys = new WeakMap<object, string>();
  /** Ce client quitte la salle de lui-même ; `null` tant qu'il y reste. */
  private leaving: Promise<void> | null = null;
  private closed = false;
  private changeListener: ((membership: LobbyMembership) => void) | null = null;
  private startListener: ((session: GameSession) => void) | null = null;
  private closeListener: (() => void) | null = null;

  constructor(
    private readonly room: Room<MatchSchema>,
    private readonly store: ReconnectionStore,
    private readonly playerId: PlayerId,
  ) {
    store.save(room.reconnectionToken);
    room.reconnection.maxRetries = QUICK_RETRIES;
    room.onReconnect(() => {
      store.save(room.reconnectionToken);
      // Le décodeur a déjà retiré ce qui a disparu pendant la coupure ; la
      // relecture complète couvre le cas où il n'a pas pu le faire.
      this.game?.resync();
    });

    // Avant le premier état : rien de ce que le SDK décode n'échappe.
    room.serializer.decoder.triggerChanges = (changes) =>
      this.note(changes as ReadonlyArray<DecodedChange>);
    room.onStateChange((state) => this.read(state));
    for (const type of SERVER_EVENTS) {
      room.onMessage(type, (payload: never) =>
        this.game?.receive(type, payload),
      );
    }
    room.onLeave(() => {
      this.closed = true;
      if (!this.leaving) this.closeListener?.();
    });
  }

  onChange(listener: (membership: LobbyMembership) => void): void {
    this.changeListener = listener;
    if (this.membership) listener(this.membership);
  }

  takeSeat(seat: number): void {
    this.room.send("takeSeat", { seat });
  }

  launch(): void {
    this.room.send("startMatch", {});
  }

  onStart(listener: (session: GameSession) => void): void {
    this.startListener = listener;
    if (this.game) listener(this.game);
  }

  onClose(listener: () => void): void {
    this.closeListener = listener;
    if (this.closed && !this.leaving) listener();
  }

  leave(): Promise<void> {
    if (!this.leaving) {
      this.store.save(null);
      this.leaving = this.closed
        ? Promise.resolve()
        : this.room.leave().then(() => undefined);
    }
    return this.leaving;
  }

  /**
   * Retient les cases, les spores, les pickups et les modificateurs que le SDK vient de
   * décoder : la partie n'en relira pas d'autres à sa prochaine trame.
   */
  private note(decoded: ReadonlyArray<DecodedChange>): void {
    const { cells, spores, pickups, modifiers } = this.room.state;
    for (const { ref, dynamicIndex, value } of decoded) {
      if (ref === cells) {
        const key = String(dynamicIndex);
        this.changes.cells.add(key);
        if (typeof value === "object" && value !== null) {
          this.cellKeys.set(value, key);
        }
      } else if (ref === spores) {
        // Un spore ne change pas : remplacé, c'est une autre entrée.
        this.changes.spores.add(String(dynamicIndex));
      } else if (ref === pickups) {
        this.changes.pickups.add(String(dynamicIndex));
      } else if (ref === modifiers) {
        this.changes.modifiers.add(String(dynamicIndex));
      } else {
        const key = this.cellKeys.get(ref);
        if (key !== undefined) this.changes.cells.add(key);
      }
    }
  }

  /** L'état de la room a changé : la salle d'abord, puis la partie. */
  private read(state: MatchSchema): void {
    // Avant sa première synchronisation, l'état de la room est vide.
    if (!state.phase || !state.config || !state.seats) return;
    const status: LobbyStatus = {
      phase: state.phase as LobbyPhase,
      config: lobbyConfigOf(state),
      seats: [...state.seats].map((seat) => ({
        playerId: seat.playerId,
        label: seat.label,
        teamId: seat.teamId,
        teamLabel: seat.teamLabel,
        teamColor: seat.teamColor,
        occupied: seat.occupied,
        connected: seat.connected,
        host: seat.host,
      })),
    };
    const shown = JSON.stringify(status);
    if (shown !== this.shown) {
      this.shown = shown;
      this.membership = {
        view: { roomId: this.room.roomId, ...status },
        playerId: this.playerId,
      };
      this.changeListener?.(this.membership);
    }
    if (status.phase !== "playing") return;
    if (this.game) {
      this.game.stateChanged();
      return;
    }
    // La partie est lancée, et ce client y a son joueur : elle commence ici.
    if (!state.players.has(this.playerId)) return;
    this.game = new MatchSession(
      {
        state,
        send: (type, payload) => this.room.send(type, payload),
        leave: () => void this.leave().catch(() => undefined),
      },
      this.playerId,
      this.changes,
    );
    this.startListener?.(this.game);
  }
}
