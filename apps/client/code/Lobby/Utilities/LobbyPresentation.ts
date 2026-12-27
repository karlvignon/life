import { readyToStart, type SeatView } from "@/shared/content/lobby";
import type { PlayerId } from "@/shared/content/players";
import { teamLabelMessage } from "../../Core/I18n/content";
import { literal, message, type Message } from "../../Core/I18n/Message";
import type { LobbyScreenState } from "../Types/LobbyScreen.type";

/** `you` : la place de ce client ; `away` : son joueur a perdu la connexion. */
export type SeatStatus = "you" | "taken" | "away" | "free";

export interface SeatLine {
  /** Rang de la place : ce qui la désigne auprès du serveur. */
  readonly seat: number;
  /** À prendre : un clic la demande. */
  readonly selectable: boolean;
  /** Le pseudo de qui la tient, ou ce qui la dit libre. */
  readonly name: Message;
  /** Ce qui se dit d'une place prise, dans l'ordre : toi, absent, hôte. */
  readonly notes: ReadonlyArray<Message>;
  readonly status: SeatStatus;
}

export interface TeamColumn {
  readonly label: Message;
  readonly color: number;
  readonly seats: ReadonlyArray<SeatLine>;
}

/** L'écran d'avant-partie, prêt à dessiner : que des messages et des couleurs. */
export interface LobbyPresentation {
  readonly title: Message;
  readonly subtitle: Message;
  /** Places rangées par équipe, dans l'ordre de l'effectif ; vide hors salle. */
  readonly teams: ReadonlyArray<TeamColumn>;
  /** Le bouton de lancement ; `null` pour qui n'est pas l'hôte. */
  readonly launch: {
    readonly label: Message;
    readonly enabled: boolean;
  } | null;
}

function statusOf(seat: SeatView, playerId: string | null): SeatStatus {
  if (!seat.occupied) return "free";
  if (seat.playerId === playerId) return "you";
  return seat.connected ? "taken" : "away";
}

/** Les mentions d'une place prise. */
function seatNotes(seat: SeatView, status: SeatStatus): Message[] {
  return [
    ...(status === "you" ? [message("lobby:seat.note.you")] : []),
    // Sa propre place aussi : il a quitté la partie, elle l'attend.
    ...(status === "away" || !seat.connected
      ? [message("lobby:seat.note.away")]
      : []),
    ...(seat.host ? [message("lobby:seat.note.host")] : []),
  ];
}

/**
 * Les mentions d'une place, déjà traduites, telles qu'elles suivent son nom
 * sur un écran en caractères : ` (you, host)`, ou rien.
 */
export function joinSeatNotes(notes: ReadonlyArray<string>): string {
  return notes.length > 0 ? ` (${notes.join(", ")})` : "";
}

/**
 * Le libellé d'une place en `maxLength` caractères au plus, d'un nom et de
 * mentions (`joinSeatNotes`) déjà traduits : c'est le nom qui s'abrège, ses
 * mentions restent lisibles.
 */
export function fitSeatLabel(
  name: string,
  notes: string,
  maxLength: number,
): string {
  const label = `${name}${notes}`;
  if (label.length <= maxLength) return label;
  const room = maxLength - notes.length;
  // Pas même la place d'une lettre du nom : le libellé se coupe entier.
  if (room < 2) return `${label.slice(0, Math.max(0, maxLength - 1))}…`;
  return `${name.slice(0, room - 1)}…${notes}`;
}

/** Ce qu'un clic peut demander parmi ces places. */
export type SeatChoice =
  /** Rien : la salle est pleine, ou la partie lancée. */
  | "none"
  /** Une place libre. */
  | "free"
  /** La sienne : le joueur revient dans sa partie. */
  | "own";

/** Range des places par équipe, dans l'ordre de l'effectif. */
export function presentTeams(
  seats: ReadonlyArray<SeatView>,
  playerId: PlayerId | null,
  choice: SeatChoice,
): TeamColumn[] {
  const teams = new Map<string, { column: TeamColumn; lines: SeatLine[] }>();
  seats.forEach((seat, index) => {
    let team = teams.get(seat.teamId);
    if (!team) {
      const lines: SeatLine[] = [];
      team = {
        lines,
        column: {
          label: teamLabelMessage(seat.teamId, seat.teamLabel),
          color: seat.teamColor,
          seats: lines,
        },
      };
      teams.set(seat.teamId, team);
    }
    const status = statusOf(seat, playerId);
    team.lines.push({
      seat: index,
      name:
        status === "free" ? message("lobby:seat.free") : literal(seat.label),
      notes: status === "free" ? [] : seatNotes(seat, status),
      status,
      selectable:
        (choice === "free" && status === "free") ||
        (choice === "own" && status === "you"),
    });
  });
  return [...teams.values()].map(({ column }) => column);
}

/** Traduit l'attente (connexion, puis salle) en ce que l'écran affiche. */
export function presentLobby(
  state: Exclude<LobbyScreenState, { kind: "browsing" }>,
): LobbyPresentation {
  if (state.kind === "connecting") {
    return state.failures === 0
      ? {
          title: message("lobby:connecting.title"),
          subtitle: message("lobby:connecting.subtitle"),
          teams: [],
          launch: null,
        }
      : {
          title: message("lobby:unreachable.title"),
          subtitle: message("lobby:unreachable.subtitle", {
            attempt: state.failures + 1,
          }),
          teams: [],
          launch: null,
        };
  }
  if (state.membership === null) {
    return {
      title: message("lobby:joining.title"),
      subtitle: message("lobby:joining.subtitle"),
      teams: [],
      launch: null,
    };
  }
  const { view, playerId } = state.membership;
  const taken = view.seats.filter((seat) => seat.occupied).length;
  const ready = readyToStart(view);
  const isHost = view.seats.some(
    (seat) => seat.host && seat.playerId === playerId,
  );
  let title = message("lobby:room.title.waiting");
  if (view.phase === "playing") title = message("lobby:room.title.starting");
  else if (ready) {
    title = message(
      isHost ? "lobby:room.title.ready" : "lobby:room.title.waitingForHost",
    );
  }
  return {
    title,
    subtitle: message("lobby:room.players", {
      taken,
      total: view.seats.length,
    }),
    teams: presentTeams(
      view.seats,
      playerId,
      view.phase === "waiting" ? "free" : "none",
    ),
    launch:
      isHost && view.phase === "waiting"
        ? { label: message("lobby:room.launch"), enabled: ready }
        : null,
  };
}
