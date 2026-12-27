import type { LobbyConfig } from "@/shared/content/lobbyConfig";
import { AUTH_ERROR } from "@/shared/contracts/account";
import { COLLECTION_ERROR } from "@/shared/contracts/collection";
import type { CardId } from "@/shared/content/cards/Card.type";
import type {
  Account,
  AccountOutcome,
  Accounts,
  AccountScreenState,
  SignUp,
} from "../Account/main";
import {
  toggleDeckCard,
  type Collection,
  type CollectionOutcome,
  type Collections,
  type DeckScreenState,
} from "../Deck/main";
import type {
  LobbyDirectory,
  LobbyScreenState,
  LobbySession,
  Matchmaker,
} from "../Lobby/main";
import { message, type Message } from "../Core/I18n/Message";
import type { GameSession } from "../Net/main";

/** Ce que l'application montre, d'un bout à l'autre de sa vie. */
export type AppScreen =
  | AccountScreenState
  | LobbyScreenState
  | DeckScreenState
  | { readonly kind: "playing" };

export interface AppFlowOptions {
  readonly accounts: Accounts;
  readonly matchmaker: Matchmaker;
  readonly collections: Collections;
  /** Affiche l'écran courant ; appelé à chaque changement. */
  readonly show: (screen: AppScreen) => void;
  /** Lance le jeu sur cette session ; ce qu'il renvoie sait l'arrêter. */
  readonly startGame: (session: GameSession) => { destroy(): void };
  /** Attente avant de retenter une connexion manquée, en millisecondes. */
  readonly retryDelayMs?: number;
  /** L'attente elle-même ; un test passe la sienne. */
  readonly wait?: (ms: number) => Promise<void>;
}

export const DEFAULT_RETRY_DELAY_MS = 1500;

export const JOIN_REFUSED = message("app:notice.joinRefused");
export const CREATE_REFUSED = message("app:notice.createRefused");
export const DECK_LOAD_FAILED = message("app:notice.deckLoadFailed");
export const DECK_SAVE_REFUSED = message("app:notice.deckSaveRefused");
export const CARD_REMOVE_REFUSED = message("app:notice.cardRemoveRefused");
export const GAME_FAILED = message("app:notice.gameFailed");

/** Le deck que le joueur compose, entre la liste des lobbies et le serveur. */
interface DeckDraft {
  collection: Collection | null;
  cards: ReadonlyArray<CardId>;
  busy: boolean;
  notice: Message | null;
}

/**
 * Le parcours d'un client : serveur joint → compte → liste des lobbies →
 * attente → partie. Il n'y a pas de partie sans serveur : tant qu'il ne
 * répond pas, le client retente ; s'il perd la liste ou sa salle, il repart
 * du début.
 *
 * Rien ne s'ouvre sans compte : le client retrouve celui de sa dernière
 * visite, sinon il montre l'écran de connexion et attend. Une fois connecté
 * il reprend d'abord la place qu'il tenait (page rechargée, réseau coupé),
 * sinon il choisit dans la liste.
 *
 * Depuis la liste il peut composer son deck : l'écran du deck la recouvre,
 * et rien n'est gardé avant qu'il ne le demande.
 */
export class AppFlow {
  private directory: LobbyDirectory | null = null;
  private lobby: LobbySession | null = null;
  private game: { destroy(): void } | null = null;
  /** Le compte sous lequel ce client joue ; `null` tant qu'il n'en a pas. */
  private account: Account | null = null;
  /** L'écran de connexion est affiché : lui seul peut demander un compte. */
  private signedOut = false;
  /** Pourquoi la dernière demande a échoué, jusqu'à la suivante. */
  private notice: Message | null = null;
  /** Le deck en cours de composition ; `null` hors de son écran. */
  private deck: DeckDraft | null = null;
  /** Une entrée est en cours : une seule demande à la fois. */
  private entering = false;
  /** Change à chaque étape : ce qui vient d'une étape passée est ignoré. */
  private generation = 0;
  private stopped = false;
  private readonly retryDelayMs: number;
  private readonly wait: (ms: number) => Promise<void>;

  constructor(private readonly options: AppFlowOptions) {
    this.retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
    this.wait =
      options.wait ??
      ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  /** Joint le serveur, autant de fois qu'il faut. */
  start(): Promise<void> {
    return this.connect(null);
  }

  /** `notice` : ce que la liste dira en s'ouvrant, s'il y a quelque chose à dire. */
  private async connect(notice: Message | null): Promise<void> {
    const { accounts, matchmaker, show } = this.options;
    const generation = ++this.generation;
    this.signedOut = false;
    for (let failures = 0; this.isCurrent(generation); failures += 1) {
      show({ kind: "connecting", failures });
      try {
        // Redemandé à chaque connexion : un jeton peut avoir expiré depuis.
        const account = await accounts.restore();
        if (!this.isCurrent(generation)) return;
        this.account = account;
        if (!account) {
          this.showSignIn(null);
          return;
        }
        const resumed = await matchmaker.resume();
        if (resumed) {
          if (this.isCurrent(generation)) this.enter(resumed);
          else await resumed.leave();
          return;
        }
        const directory = await matchmaker.browse();
        if (this.isCurrent(generation)) this.browse(directory, notice);
        else await directory.leave();
        return;
      } catch {
        await this.wait(this.retryDelayMs);
      }
    }
  }

  /** Se connecte au compte de cet e-mail. */
  signIn(email: string, password: string): Promise<void> {
    return this.authenticate(() =>
      this.options.accounts.signIn(email, password),
    );
  }

  /** Ouvre un compte, et s'y connecte. */
  register(signUp: SignUp): Promise<void> {
    return this.authenticate(() => this.options.accounts.register(signUp));
  }

  /** Quitte la salle courante et oublie le compte sur ce client. */
  async signOut(): Promise<void> {
    await this.leaveCurrent();
    const generation = this.generation;
    // Serveur injoignable ou non, le compte est oublié ici.
    await this.options.accounts.signOut().catch(() => undefined);
    this.account = null;
    if (this.isCurrent(generation)) this.showSignIn(null);
  }

  /** Prend cette place dans ce lobby de la liste. */
  joinLobby(roomId: string, seat: number): Promise<void> {
    return this.tryEnter(
      () => this.options.matchmaker.join(roomId, seat),
      JOIN_REFUSED,
    );
  }

  /** Ouvre un lobby avec cette configuration, et y entre. */
  createLobby(config: LobbyConfig): Promise<void> {
    return this.tryEnter(
      () => this.options.matchmaker.create(config),
      CREATE_REFUSED,
    );
  }

  /** Ouvre l'écran du deck par-dessus la liste, et y charge la collection. */
  async openDeck(): Promise<void> {
    if (!this.directory || this.entering || this.deck) return;
    const deck: DeckDraft = {
      collection: null,
      cards: [],
      busy: true,
      notice: null,
    };
    this.deck = deck;
    this.showDeck();
    const outcome = await this.ask(() => this.options.collections.load());
    if (this.deck !== deck) return;
    deck.busy = false;
    if (outcome.ok) {
      deck.collection = outcome.collection;
      deck.cards = outcome.collection.deck;
    } else {
      deck.notice = DECK_LOAD_FAILED;
    }
    this.showDeck();
  }

  /** Met cette carte dans le deck en cours, ou l'en retire. */
  toggleDeckCard(cardId: CardId): void {
    const { deck } = this;
    if (!deck?.collection || deck.busy) return;
    deck.cards = toggleDeckCard(deck.cards, cardId);
    deck.notice = null;
    this.showDeck();
  }

  /** Garde le deck en cours, puis revient à la liste. */
  async saveDeck(): Promise<void> {
    const { deck } = this;
    if (!deck?.collection || deck.busy) return;
    const { cards } = deck;
    const outcome = await this.request(deck, () =>
      this.options.collections.saveDeck(cards),
    );
    if (this.deck !== deck) return;
    if (outcome.ok) this.closeDeck();
    else {
      deck.notice = DECK_SAVE_REFUSED;
      this.showDeck();
    }
  }

  /** Ne garde plus cette carte créée ; elle sort aussi du deck en cours. */
  async removeCard(cardId: CardId): Promise<void> {
    const { deck } = this;
    if (!deck?.collection || deck.busy) return;
    const outcome = await this.request(deck, () =>
      this.options.collections.removeCard(cardId),
    );
    if (this.deck !== deck) return;
    if (outcome.ok) {
      deck.collection = outcome.collection;
      deck.cards = deck.cards.filter((id) => id !== cardId);
    } else {
      deck.notice = CARD_REMOVE_REFUSED;
    }
    this.showDeck();
  }

  /** Revient à la liste sans rien garder. */
  closeDeck(): void {
    if (!this.deck) return;
    this.deck = null;
    this.showList();
  }

  /** Demande une autre place dans la salle courante ; le serveur décide. */
  takeSeat(seat: number): void {
    this.lobby?.takeSeat(seat);
  }

  /** Demande à lancer la partie de la salle courante ; le serveur décide. */
  launchGame(): void {
    this.lobby?.launch();
  }

  /** Quitte la partie ou la salle courante, et revient à la liste. */
  leave(): Promise<void> {
    return this.backToList(null);
  }

  /**
   * La partie de ce client s'est arrêtée sur une erreur : il quitte sa salle
   * et revient à la liste, qui le dit. Sa place l'y attend, comme après tout
   * départ en cours de partie.
   */
  gameFailed(): Promise<void> {
    return this.backToList(GAME_FAILED);
  }

  /** Arrête tout : plus rien n'est affiché ni retenté. */
  async stop(): Promise<void> {
    this.stopped = true;
    await this.leaveCurrent();
  }

  private isCurrent(generation: number): boolean {
    return generation === this.generation && !this.stopped;
  }

  private showSignIn(issue: AccountScreenState["issue"], busy = false): void {
    this.signedOut = true;
    this.options.show({ kind: "signedOut", issue, busy });
  }

  /** Demande un compte au serveur ; refusé, l'écran dit pourquoi. */
  private async authenticate(
    attempt: () => Promise<AccountOutcome>,
  ): Promise<void> {
    if (!this.signedOut || this.entering) return;
    const generation = this.generation;
    this.entering = true;
    this.showSignIn(null, true);
    let outcome: AccountOutcome;
    try {
      outcome = await attempt();
    } catch {
      outcome = { ok: false, issue: AUTH_ERROR.unavailable };
    } finally {
      this.entering = false;
    }
    if (!this.isCurrent(generation)) return;
    if (outcome.ok) await this.start();
    else this.showSignIn(outcome.issue);
  }

  /** Une demande sur le deck : l'écran attend, puis montre la suite. */
  private async request(
    deck: DeckDraft,
    send: () => Promise<CollectionOutcome>,
  ): Promise<CollectionOutcome> {
    deck.busy = true;
    deck.notice = null;
    this.showDeck();
    const outcome = await this.ask(send);
    deck.busy = false;
    return outcome;
  }

  /** Un serveur qui ne répond pas est un refus comme un autre. */
  private async ask(
    send: () => Promise<CollectionOutcome>,
  ): Promise<CollectionOutcome> {
    try {
      return await send();
    } catch {
      return { ok: false, issue: COLLECTION_ERROR.unavailable };
    }
  }

  private showDeck(): void {
    const { deck } = this;
    if (!deck) return;
    this.options.show({
      kind: "deck",
      collection: deck.collection,
      deck: deck.cards,
      busy: deck.busy,
      notice: deck.notice,
    });
  }

  private browse(directory: LobbyDirectory, notice: Message | null): void {
    const generation = ++this.generation;
    this.directory = directory;
    this.deck = null;
    this.notice = notice;
    this.showList();
    directory.onChange(() => {
      if (this.isCurrent(generation)) this.showList();
    });
    directory.onClose(() => {
      if (!this.isCurrent(generation)) return;
      this.directory = null;
      this.deck = null;
      void this.start();
    });
  }

  private showList(): void {
    if (!this.directory || !this.account) return;
    // La liste change sous l'écran du deck : il reste devant.
    if (this.deck) return this.showDeck();
    const { lobbies } = this.directory;
    this.options.show({
      kind: "browsing",
      lobbies,
      notice: this.notice,
      signedInAs: this.account.displayName,
      playerId: this.account.id,
    });
  }

  /** Quitte la liste pour une salle ; refusé, on y reste en disant pourquoi. */
  private async tryEnter(
    find: () => Promise<LobbySession>,
    refusal: Message,
  ): Promise<void> {
    const directory = this.directory;
    if (!directory || this.entering || this.deck) return;
    const generation = this.generation;
    this.entering = true;
    this.notice = null;
    let lobby: LobbySession;
    try {
      lobby = await find();
    } catch {
      this.notice = refusal;
      if (this.isCurrent(generation)) this.showList();
      return;
    } finally {
      this.entering = false;
    }
    // Entre-temps l'application a pris un autre chemin : on rend la place.
    if (!this.isCurrent(generation)) {
      await lobby.leave().catch(() => undefined);
      return;
    }
    this.directory = null;
    this.enter(lobby);
    await directory.leave().catch(() => undefined);
  }

  private enter(lobby: LobbySession): void {
    const generation = ++this.generation;
    this.lobby = lobby;
    this.options.show({ kind: "waiting", membership: lobby.membership });
    lobby.onChange((membership) => {
      if (this.isCurrent(generation) && !this.game) {
        this.options.show({ kind: "waiting", membership });
      }
    });
    lobby.onStart((session) => {
      if (!this.isCurrent(generation) || this.game) return;
      this.options.show({ kind: "playing" });
      this.game = this.options.startGame(session);
    });
    lobby.onClose(() => {
      if (!this.isCurrent(generation)) return;
      this.lobby = null;
      try {
        this.dropGame();
      } finally {
        void this.start();
      }
    });
  }

  /**
   * Quitte ce qui est en cours, puis rouvre la liste. Elle se rouvre même si
   * le jeu n'a pas su s'arrêter : l'erreur remonte ensuite à qui a demandé.
   */
  private async backToList(notice: Message | null): Promise<void> {
    try {
      await this.leaveCurrent();
    } finally {
      await this.connect(notice);
    }
  }

  private async leaveCurrent(): Promise<void> {
    this.generation += 1;
    this.signedOut = false;
    const { lobby, directory } = this;
    this.lobby = null;
    this.directory = null;
    this.deck = null;
    try {
      this.dropGame();
    } finally {
      // Même si le jeu s'arrête mal : un client resté dans sa salle la
      // garderait ouverte pour tous. Une salle déjà perdue ne se quitte
      // pas : rien à attendre d'elle.
      await Promise.allSettled([lobby?.leave(), directory?.leave()]);
    }
  }

  private dropGame(): void {
    const { game } = this;
    // Oublié d'abord : un jeu qui lève en s'arrêtant ne reste pas le jeu
    // courant, où il empêcherait la salle suivante de s'afficher.
    this.game = null;
    game?.destroy();
  }
}
