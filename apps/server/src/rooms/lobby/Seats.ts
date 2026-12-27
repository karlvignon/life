import { emptySeats, seatLabelOf, type SeatView } from "@/shared/content/lobby";
import type { LobbyConfig } from "@/shared/content/lobbyConfig";
import type { PlayerId } from "@/shared/content/players";

/**
 * Places d'une room : quel compte tient quel joueur de l'effectif. Une place
 * se désigne par son rang, un compte par son identifiant : rien ici ne
 * connaît le transport.
 */
export class Seats {
  private readonly seats: SeatView[];
  /**
   * Rang de la place de chaque compte. Rangé par ordre d'arrivée : le
   * premier est l'hôte.
   */
  private readonly held = new Map<PlayerId, number>();

  constructor(config: LobbyConfig) {
    this.seats = emptySeats(config);
  }

  /** Places dans l'ordre de l'effectif. Une copie : la modifier ne change rien. */
  get view(): SeatView[] {
    const host = this.hostId === null ? -1 : this.held.get(this.hostId);
    return this.seats.map((seat, index) => ({ ...seat, host: index === host }));
  }

  /**
   * L'hôte de la room : le compte présent depuis le plus longtemps, `null`
   * si elle est vide. S'il s'en va, le suivant prend sa suite.
   */
  get hostId(): PlayerId | null {
    const [first] = this.held.keys();
    return first ?? null;
  }

  /** Comptes assis, dans l'ordre des places. */
  get accounts(): PlayerId[] {
    return this.seats
      .filter((seat) => seat.occupied)
      .map((seat) => seat.playerId);
  }

  /** Rang de la place que tient ce compte, `null` s'il n'en a pas. */
  seatOf(accountId: PlayerId): number | null {
    return this.held.get(accountId) ?? null;
  }

  /**
   * Assoit ce compte à la place voulue, ou à la première libre s'il n'en
   * demande pas, et renvoie son rang. `null` si la place est prise ou
   * n'existe pas : rien ne change alors, et un compte déjà assis le reste.
   */
  take(accountId: PlayerId, label: string, wanted?: number): number | null {
    const current = this.seatOf(accountId);
    if (current !== null && (wanted === undefined || wanted === current)) {
      return current;
    }
    const index = this.seats.findIndex(
      (seat, rank) =>
        !seat.occupied && (wanted === undefined || rank === wanted),
    );
    if (index < 0) return null;
    if (current !== null) this.vacate(current);
    // Changer de place garde le rang d'arrivée : l'hôte le reste.
    this.held.set(accountId, index);
    this.seats[index] = {
      ...this.seats[index]!,
      playerId: accountId,
      label,
      occupied: true,
      connected: true,
    };
    return index;
  }

  /**
   * Déplace un compte déjà assis vers cette place libre, et renvoie son
   * rang. `null`, sans rien changer, s'il n'est pas assis ou si elle est
   * prise.
   */
  move(accountId: PlayerId, wanted: number): number | null {
    const current = this.seatOf(accountId);
    if (current === null) return null;
    return this.take(accountId, this.seats[current]!.label, wanted);
  }

  /** Marque ce compte absent ou revenu ; sa place reste la sienne. */
  setConnected(accountId: PlayerId, connected: boolean): void {
    const index = this.held.get(accountId);
    if (index === undefined) return;
    this.seats[index] = { ...this.seats[index]!, connected };
  }

  /** Libère la place de ce compte. Sans effet s'il n'en a pas. */
  release(accountId: PlayerId): void {
    const index = this.held.get(accountId);
    if (index === undefined) return;
    this.held.delete(accountId);
    this.vacate(index);
  }

  private vacate(index: number): void {
    this.seats[index] = {
      ...this.seats[index]!,
      playerId: "",
      label: seatLabelOf(index),
      occupied: false,
      connected: false,
    };
  }
}
