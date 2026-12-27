import { seatCount, type LobbyConfig } from "./lobbyConfig";
import type { PlayerId } from "./players";
import { createTeams } from "./roster";
import type { TeamId } from "./teams";

/** Une room attend ses joueurs, puis héberge leur partie. */
export type LobbyPhase = "waiting" | "playing";

/** Une place de la room : un joueur de l'effectif, pris ou non. */
export interface SeatView {
  /** Compte qui tient la place : le joueur de la partie. Vide si elle est libre. */
  readonly playerId: PlayerId;
  /** Pseudo de qui la tient ; le nom de la place tant qu'elle est libre. */
  readonly label: string;
  readonly teamId: TeamId;
  readonly teamLabel: string;
  readonly teamColor: number;
  /** Un compte tient cette place. */
  readonly occupied: boolean;
  /** Ce compte est connecté ; faux le temps d'une reconnexion, ou s'il est parti. */
  readonly connected: boolean;
  /**
   * Ce compte est l'hôte de la room : lui seul peut lancer la partie. Une
   * room occupée en a toujours un, et un seul.
   */
  readonly host: boolean;
}

/**
 * Ce qu'un client voit d'une room. Donnée sérialisable, indépendante du
 * transport : c'est ce qu'affichent la liste des lobbies et l'écran d'attente.
 */
export interface LobbyView {
  readonly roomId: string;
  readonly phase: LobbyPhase;
  readonly config: LobbyConfig;
  /**
   * Places dans l'ordre de l'effectif, équipe par équipe. Une place se
   * désigne par son rang dans cette liste.
   */
  readonly seats: ReadonlyArray<SeatView>;
}

/**
 * Ce qu'une room publie d'elle-même : la vue, sans son identifiant. Ses
 * clients le lisent dans l'état synchronisé, les autres dans la liste des
 * lobbies : on voit les places avant d'entrer.
 */
export type LobbyStatus = Omit<LobbyView, "roomId">;

/** Places encore libres. */
export function freeSeatCount({ seats }: Pick<LobbyView, "seats">): number {
  return seats.filter((seat) => !seat.occupied).length;
}

/** Rang de la place que tient ce compte ; -1 s'il n'en a pas. */
export function seatIndexOf(
  { seats }: Pick<LobbyView, "seats">,
  playerId: PlayerId | null,
): number {
  if (!playerId) return -1;
  return seats.findIndex((seat) => seat.occupied && seat.playerId === playerId);
}

/**
 * Ce compte peut-il entrer dans cette room ? Tant qu'elle attend, s'il lui
 * reste une place. Une fois la partie lancée, les places sont à leurs
 * joueurs : seul celui qui en tient une peut y revenir.
 */
export function canEnter(
  lobby: Pick<LobbyView, "phase" | "seats">,
  playerId: PlayerId | null,
): boolean {
  if (seatIndexOf(lobby, playerId) >= 0) return true;
  return lobby.phase === "waiting" && freeSeatCount(lobby) > 0;
}

/**
 * La room peut-elle lancer sa partie ? Toutes ses places doivent être
 * prises : un joueur sans compte ne jouerait pas. Le serveur l'exige, et
 * l'écran d'attente s'en sert pour activer le bouton de l'hôte.
 */
export function readyToStart({
  phase,
  seats,
}: Pick<LobbyView, "phase" | "seats">): boolean {
  return phase === "waiting" && seats.every((seat) => seat.occupied);
}

/** Nom de la place de rang `index`, tant que personne ne la tient. */
export function seatLabelOf(index: number): string {
  return `Player ${index + 1}`;
}

/** Places d'un lobby, toutes libres, dans l'ordre de l'effectif. */
export function emptySeats(config: LobbyConfig): SeatView[] {
  const teams = createTeams(config.teamCount);
  return Array.from({ length: seatCount(config) }, (_, index) => {
    const team = teams[Math.floor(index / config.playersPerTeam)]!;
    return {
      playerId: "",
      label: seatLabelOf(index),
      teamId: team.id,
      teamLabel: team.label,
      teamColor: team.color,
      occupied: false,
      connected: false,
      host: false,
    };
  });
}
