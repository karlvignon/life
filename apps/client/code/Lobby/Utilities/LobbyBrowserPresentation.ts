import {
  canEnter,
  freeSeatCount,
  seatIndexOf,
  type LobbyView,
} from "@/shared/content/lobby";
import type { PlayerId } from "@/shared/content/players";
import { message, type Message } from "../../Core/I18n/Message";
import {
  presentTeams,
  type SeatChoice,
  type TeamColumn,
} from "./LobbyPresentation";

/** Lobbies montrés à la fois ; les autres sont sur les pages suivantes. */
export const LOBBIES_PER_PAGE = 6;

export interface LobbyRow {
  readonly roomId: string;
  readonly name: Message;
  /** Où en est la partie. */
  readonly state: Message;
  /** Places prises, et s'il en reste. */
  readonly seats: Message;
  readonly joinable: boolean;
  readonly selected: boolean;
}

/** La liste des lobbies, prête à dessiner. */
export interface LobbyBrowserPresentation {
  readonly subtitle: Message;
  readonly rows: ReadonlyArray<LobbyRow>;
  /** Page montrée, ramenée dans les bornes si la liste a raccourci. */
  readonly page: number;
  readonly pageCount: number;
  /** Le lobby choisi et ses places ; `null` tant qu'aucun ne l'est. */
  readonly detail: {
    readonly roomId: string;
    readonly name: Message;
    readonly hint: Message;
    readonly teams: ReadonlyArray<TeamColumn>;
  } | null;
}

/** Nom court d'un lobby : rien ne le nomme encore que son identifiant. */
const nameOf = ({ roomId }: LobbyView): Message =>
  message("lobby:browser.lobbyName", { id: roomId.slice(0, 4) });

/**
 * La partie que ce compte a quittée d'abord, puis les lobbies où entrer,
 * puis ceux qui sont fermés pour lui.
 */
function rank(lobby: LobbyView, playerId: PlayerId | null): number {
  if (seatIndexOf(lobby, playerId) >= 0) return 0;
  return canEnter(lobby, playerId) ? 1 : 2;
}

function seatChoiceOf(lobby: LobbyView, playerId: PlayerId | null): SeatChoice {
  if (seatIndexOf(lobby, playerId) >= 0) return "own";
  return canEnter(lobby, playerId) ? "free" : "none";
}

/**
 * Ce compte a quitté cette partie : sa place y est toujours la sienne, mais
 * plus personne ne la joue.
 */
function leftBy(lobby: LobbyView, playerId: PlayerId | null): boolean {
  const seat = lobby.seats[seatIndexOf(lobby, playerId)];
  return seat !== undefined && !seat.connected;
}

function stateOf(lobby: LobbyView, playerId: PlayerId | null): Message {
  if (leftBy(lobby, playerId)) return message("lobby:browser.state.left");
  return message(
    lobby.phase === "waiting"
      ? "lobby:browser.state.waiting"
      : "lobby:browser.state.playing",
  );
}

function hintOf(lobby: LobbyView, playerId: PlayerId | null): Message {
  if (leftBy(lobby, playerId)) return message("lobby:browser.hint.left");
  if (seatIndexOf(lobby, playerId) >= 0) {
    return message("lobby:browser.hint.own");
  }
  if (canEnter(lobby, playerId)) return message("lobby:browser.hint.free");
  return message(
    lobby.phase === "waiting"
      ? "lobby:browser.hint.full"
      : "lobby:browser.hint.playing",
  );
}

/** `playerId` : le compte de ce client, qui retrouve sa place en partie. */
export function presentBrowser(
  lobbies: ReadonlyArray<LobbyView>,
  selectedId: string | null,
  requestedPage: number,
  playerId: PlayerId | null = null,
): LobbyBrowserPresentation {
  const sorted = [...lobbies].sort(
    (a, b) => rank(a, playerId) - rank(b, playerId),
  );
  const pageCount = Math.max(1, Math.ceil(sorted.length / LOBBIES_PER_PAGE));
  const page = Math.min(pageCount - 1, Math.max(0, requestedPage));
  const selected = lobbies.find((lobby) => lobby.roomId === selectedId);
  const joinable = lobbies.filter((lobby) => canEnter(lobby, playerId)).length;
  return {
    subtitle:
      lobbies.length === 0
        ? message("lobby:browser.empty")
        : message("lobby:browser.summary", {
            open: lobbies.length,
            joinable,
          }),
    rows: sorted
      .slice(page * LOBBIES_PER_PAGE, (page + 1) * LOBBIES_PER_PAGE)
      .map((lobby) => {
        const free = freeSeatCount(lobby);
        const total = lobby.seats.length;
        return {
          roomId: lobby.roomId,
          name: nameOf(lobby),
          state: stateOf(lobby, playerId),
          seats: message(
            free === 0 ? "lobby:browser.seatsFull" : "lobby:browser.seats",
            { taken: total - free, total },
          ),
          joinable: canEnter(lobby, playerId),
          selected: lobby === selected,
        };
      }),
    page,
    pageCount,
    detail: selected
      ? {
          roomId: selected.roomId,
          name: nameOf(selected),
          hint: hintOf(selected, playerId),
          teams: presentTeams(
            selected.seats,
            playerId,
            seatChoiceOf(selected, playerId),
          ),
        }
      : null,
  };
}
