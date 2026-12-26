import { readyToStart, type SeatView } from "@/server/src/content/lobby";
import type { PlayerId } from "@/server/src/content/players";
import type { LobbyScreenState } from "../Types/LobbyScreen.type";

/** `you` : la place de ce client ; `away` : son joueur a perdu la connexion. */
export type SeatStatus = "you" | "taken" | "away" | "free";

export interface SeatLine {
  /** Rang de la place : ce qui la désigne auprès du serveur. */
  readonly seat: number;
  /** À prendre : un clic la demande. */
  readonly selectable: boolean;
  /** Le pseudo, suivi de ses mentions. */
  readonly label: string;
  /** Ce que `label` ajoute au pseudo : ` (you, host)`, ou rien. */
  readonly notes: string;
  readonly status: SeatStatus;
}

export interface TeamColumn {
  readonly label: string;
  readonly color: number;
  readonly seats: ReadonlyArray<SeatLine>;
}

/** L'écran d'avant-partie, prêt à dessiner : que du texte et des couleurs. */
export interface LobbyPresentation {
  readonly title: string;
  readonly subtitle: string;
  /** Places rangées par équipe, dans l'ordre de l'effectif ; vide hors salle. */
  readonly teams: ReadonlyArray<TeamColumn>;
  /** Le bouton de lancement ; `null` pour qui n'est pas l'hôte. */
  readonly launch: { readonly label: string; readonly enabled: boolean } | null;
}

function statusOf(seat: SeatView, playerId: string | null): SeatStatus {
  if (!seat.occupied) return "free";
  if (seat.playerId === playerId) return "you";
  return seat.connected ? "taken" : "away";
}

/** Les mentions d'une place prise, telles qu'elles suivent son pseudo. */
function seatNotes(seat: SeatView, status: SeatStatus): string {
  const notes = [
    ...(status === "you" ? ["you"] : []),
    // Sa propre place aussi : il a quitté la partie, elle l'attend.
    ...(status === "away" || !seat.connected ? ["away"] : []),
    ...(seat.host ? ["host"] : []),
  ];
  return notes.length > 0 ? ` (${notes.join(", ")})` : "";
}

/**
 * Le libellé d'une place en `maxLength` caractères au plus : c'est le pseudo
 * qui s'abrège, ses mentions restent lisibles.
 */
export function fitSeatLabel(
  { label, notes }: Pick<SeatLine, "label" | "notes">,
  maxLength: number,
): string {
  if (label.length <= maxLength) return label;
  const room = maxLength - notes.length;
  // Pas même la place d'une lettre du pseudo : le libellé se coupe entier.
  if (room < 2) return `${label.slice(0, Math.max(0, maxLength - 1))}…`;
  const name = label.slice(0, label.length - notes.length);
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
        column: { label: seat.teamLabel, color: seat.teamColor, seats: lines },
      };
      teams.set(seat.teamId, team);
    }
    const status = statusOf(seat, playerId);
    const notes = status === "free" ? "" : seatNotes(seat, status);
    team.lines.push({
      seat: index,
      label: status === "free" ? "Free seat" : `${seat.label}${notes}`,
      notes,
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
          title: "Connecting…",
          subtitle: "Reaching the server",
          teams: [],
          launch: null,
        }
      : {
          title: "Server unreachable",
          subtitle: `Retrying… (attempt ${state.failures + 1})`,
          teams: [],
          launch: null,
        };
  }
  if (state.membership === null) {
    return {
      title: "Joining…",
      subtitle: "Entering a lobby",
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
  let title = "Waiting for players";
  if (view.phase === "playing") title = "Game starting…";
  else if (ready) title = isHost ? "Ready to start" : "Waiting for the host";
  return {
    title,
    subtitle: `${taken} / ${view.seats.length} players`,
    teams: presentTeams(
      view.seats,
      playerId,
      view.phase === "waiting" ? "free" : "none",
    ),
    launch:
      isHost && view.phase === "waiting"
        ? { label: "Start game", enabled: ready }
        : null,
  };
}
