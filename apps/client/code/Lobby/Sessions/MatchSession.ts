import type { CardId } from "@/shared/content/cards/Card.type";
import type { PlayerId } from "@/shared/content/players";
import type { ServerEvents } from "@/shared/contracts/events";
import type {
  ClientMessageName,
  ClientMessages,
} from "@/shared/contracts/messages";
import type { MatchSchema } from "@/shared/schema/MatchSchema";
import type {
  GameCommand,
  GameFact,
  ReplicationFrame,
  SessionWelcome,
} from "../../Net/main";
import { frameOf, welcomeOf, type GameSession } from "../../Net/main";

/** Ce qu'il faut d'une room pour y jouer : la lire, lui écrire, la quitter. */
export interface MatchLink {
  /** L'état de la room, tenu à jour par le transport. */
  readonly state: MatchSchema;
  send<TName extends ClientMessageName>(
    type: TName,
    payload: ClientMessages[TName],
  ): void;
  leave(): void;
}

/**
 * Cases, spores, pickups et modificateurs que l'état reçu a changés depuis la
 * dernière trame, par leur clé. Le transport y note ce qu'il décode ; la session le
 * lit puis le vide.
 */
export interface MatchChanges {
  readonly cells: Set<string>;
  readonly spores: Set<string>;
  readonly pickups: Set<string>;
  readonly modifiers: Set<string>;
}

export function createMatchChanges(): MatchChanges {
  return {
    cells: new Set(),
    spores: new Set(),
    pickups: new Set(),
    modifiers: new Set(),
  };
}

/** Une carte demandée au serveur, dont la réponse n'est pas encore venue. */
type PendingCard =
  | {
      readonly kind: "play";
      readonly playerId: PlayerId;
      readonly cardId: CardId;
    }
  | {
      readonly kind: "discard";
      readonly playerId: PlayerId;
      readonly cardId: CardId;
    }
  | { readonly kind: "create"; readonly playerId: PlayerId };

/**
 * Partie hébergée par une room du serveur. L'autorité a sa propre horloge :
 * ici rien n'avance. L'état de la room arrive par le transport ; la session
 * en fait, à chaque frame du client, la trame que ses répliques appliquent.
 * Dans l'autre sens, chaque demande du joueur part en un message, sous un
 * identifiant que le serveur renvoie avec son sort.
 */
export class MatchSession implements GameSession {
  readonly welcome: SessionWelcome;
  /** La prochaine trame relit tout : la première, ou après une reprise. */
  private whole = true;
  /** L'état a changé depuis la dernière trame. */
  private stale = true;
  private knownCreatedCards = 0;
  private facts: GameFact[] = [];
  private readonly pending = new Map<string, PendingCard>();
  private commands = 0;

  constructor(
    private readonly link: MatchLink,
    /** Le joueur de ce client : son compte. */
    private readonly playerId: PlayerId,
    private readonly changes: MatchChanges = createMatchChanges(),
  ) {
    this.welcome = welcomeOf(link.state, playerId);
  }

  /** L'état de la room vient de changer. */
  stateChanged(): void {
    this.stale = true;
  }

  /** La connexion a été reprise : ce qui a changé entre-temps est inconnu. */
  resync(): void {
    this.whole = true;
    this.stale = true;
  }

  /** Le serveur annonce le sort d'une commande, ou un fait de la partie. */
  receive<TName extends keyof ServerEvents>(
    type: TName,
    payload: ServerEvents[TName],
  ): void;
  receive(
    ...[type, payload]: {
      [TName in keyof ServerEvents]: [TName, ServerEvents[TName]];
    }[keyof ServerEvents]
  ): void {
    switch (type) {
      case "mapCleared":
        this.facts.push({ type: "map:cleared" });
        return;
      case "cardPlayed":
        this.facts.push({
          type: "card:played",
          payload: {
            playerId: this.settle(payload.commandId).playerId,
            cardId: payload.cardId,
          },
        });
        return;
      case "cardCreated":
        this.facts.push({
          type: "card:created",
          payload: {
            playerId: this.settle(payload.commandId).playerId,
            cardId: payload.cardId,
          },
        });
        return;
      case "cardSaved":
        this.facts.push({
          type: "card:saved",
          payload: { playerId: this.playerId, ...payload },
        });
        return;
      case "lootPicked":
        // Adressé au seul joueur qui a ramassé le pickup.
        this.facts.push({
          type: "card:looted",
          payload: { playerId: this.playerId, cardId: payload.cardId },
        });
        return;
      case "commandRejected": {
        const asked = this.settle(payload.commandId);
        const { playerId } = asked;
        if (asked.kind === "play") {
          this.facts.push({
            type: "card:play-rejected",
            payload: { playerId, cardId: asked.cardId, reason: payload.code },
          });
        } else if (asked.kind === "create") {
          this.facts.push({
            type: "card:create-rejected",
            payload: { playerId, reason: payload.code },
          });
        } else if (asked.kind === "discard") {
          this.facts.push({
            type: "card:discard-rejected",
            payload: { playerId, cardId: asked.cardId, reason: payload.code },
          });
        }
        return;
      }
    }
  }

  /**
   * Ce qui avait été demandé sous cet identifiant, que sa réponse solde.
   * Une commande de réglage n'est pas retenue : son refus n'a rien à montrer.
   */
  private settle(
    commandId: string,
  ): PendingCard | { readonly kind: "other"; readonly playerId: PlayerId } {
    const asked = this.pending.get(commandId);
    this.pending.delete(commandId);
    return asked ?? { kind: "other", playerId: this.playerId };
  }

  advance(): void {}

  drainFrames(): ReplicationFrame[] {
    if (!this.stale && this.facts.length === 0) return [];
    const { state } = this.link;
    const frame = frameOf(state, {
      touched: this.whole ? null : this.changes,
      knownCreatedCards: this.knownCreatedCards,
      facts: this.facts,
    });
    this.whole = false;
    this.stale = false;
    this.facts = [];
    this.changes.cells.clear();
    this.changes.spores.clear();
    this.changes.pickups.clear();
    this.changes.modifiers.clear();
    this.knownCreatedCards = state.createdCards.length;
    return [frame];
  }

  send(command: GameCommand): void {
    const commandId = `c${(this.commands += 1)}`;
    switch (command.kind) {
      case "play-card":
        this.pending.set(commandId, {
          kind: "play",
          playerId: command.playerId,
          cardId: command.cardId,
        });
        this.link.send("playCard", {
          commandId,
          cardId: command.cardId,
          x: command.origin.x,
          y: command.origin.y,
        });
        return;
      case "create-card":
        this.pending.set(commandId, {
          kind: "create",
          playerId: command.playerId,
        });
        this.link.send("createCard", {
          commandId,
          cells: command.cells.map(
            ({ x, y, familyId, essenceId, powerIds }) => ({
              x,
              y,
              familyId,
              ...(essenceId !== undefined && { essenceId }),
              ...(powerIds !== undefined && { powerIds: [...powerIds] }),
            }),
          ),
          ...(command.editedCardId !== undefined && {
            editedCardId: command.editedCardId,
          }),
          ...(command.save && { save: true }),
        });
        return;
      case "discard-card":
        this.pending.set(commandId, {
          kind: "discard",
          playerId: command.playerId,
          cardId: command.cardId,
        });
        this.link.send("discardCard", { commandId, cardId: command.cardId });
        return;
      case "give-card":
        this.link.send("giveCard", {
          commandId,
          cardId: command.cardId,
          capacity: command.capacity,
        });
        return;
      case "remove-card":
        this.link.send("removeCard", { commandId, cardId: command.cardId });
        return;
      case "set-rules":
        this.link.send("setCardRules", { commandId, ...command.rules });
        return;
      case "clear-map":
        this.link.send("clearMap", { commandId });
        return;
      case "set-waypoint":
        this.link.send("setWaypoint", {
          commandId,
          position: command.position && {
            x: command.position.x,
            y: command.position.y,
          },
        });
        return;
      case "set-speed":
        // Le serveur ferme la connexion d'un message hors de sa forme.
        if (!Number.isFinite(command.stepsPerSecond)) return;
        this.link.send("setSpeed", {
          commandId,
          stepsPerSecond: Math.max(0, command.stepsPerSecond),
        });
        return;
      case "weather-override":
        this.link.send("setWeatherOverride", {
          commandId,
          override: command.override && {
            enabled: command.override.enabled,
            windStrength: command.override.windStrength,
            degrees: command.override.degrees,
          },
        });
        return;
    }
  }

  close(): void {
    this.link.leave();
  }
}
