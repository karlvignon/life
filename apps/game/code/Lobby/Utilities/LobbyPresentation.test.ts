import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOBBY_CONFIG,
  type LobbyConfig,
} from "@/server/src/content/lobbyConfig";
import {
  emptySeats,
  type LobbyPhase,
  type SeatView,
} from "@/server/src/content/lobby";
import type { LobbyMembership } from "../Types/Matchmaker.type";
import { fitSeatLabel, presentLobby } from "./LobbyPresentation";

const CONFIG: LobbyConfig = {
  ...DEFAULT_LOBBY_CONFIG,
  teamCount: 2,
  playersPerTeam: 2,
};

/** Le compte de ce client quand il n'est assis nulle part. */
const STRANGER = "account-stranger";

/**
 * Une salle dont les places données sont prises, chacune par un compte, les
 * autres libres. `me` : la place de ce client, `null` s'il n'en tient pas.
 */
function membership(
  taken: Readonly<Record<number, Partial<SeatView>>>,
  me: number | null,
  phase: LobbyPhase = "waiting",
): LobbyMembership {
  const seats = emptySeats(CONFIG).map((seat, index) =>
    index in taken
      ? {
          ...seat,
          playerId: `account-${index}`,
          label: `Name ${index}`,
          occupied: true,
          connected: true,
          ...taken[index],
        }
      : seat,
  );
  return {
    view: { roomId: "room", phase, config: CONFIG, seats },
    playerId: me === null ? STRANGER : seats[me]!.playerId,
  };
}

describe("presentLobby — before a room", () => {
  it("says it is looking for a game", () => {
    const screen = presentLobby({ kind: "connecting", failures: 0 });

    expect(screen.title).toBe("Connecting…");
    expect(screen.teams).toEqual([]);
  });

  it("says the server does not answer, and that it keeps trying", () => {
    const screen = presentLobby({ kind: "connecting", failures: 2 });

    expect(screen.title).toBe("Server unreachable");
    expect(screen.subtitle).toContain("attempt 3");
  });

  it("says it is entering a lobby until the room tells its state", () => {
    const screen = presentLobby({ kind: "waiting", membership: null });

    expect(screen.title).toBe("Joining…");
    expect(screen.teams).toEqual([]);
  });
});

describe("presentLobby — in a room", () => {
  it("counts the players and groups the seats by team", () => {
    const state = membership({ 0: {}, 2: {} }, 0);

    const screen = presentLobby({ kind: "waiting", membership: state });

    const seats = state.view.seats;
    expect(screen.title).toBe("Waiting for players");
    expect(screen.subtitle).toBe(`2 / ${seats.length} players`);
    expect(screen.teams.map(({ label, color }) => ({ label, color }))).toEqual(
      [seats[0]!, seats[2]!].map((seat) => ({
        label: seat.teamLabel,
        color: seat.teamColor,
      })),
    );
    expect(screen.teams.map((team) => team.seats.length)).toEqual([
      CONFIG.playersPerTeam,
      CONFIG.playersPerTeam,
    ]);
  });

  it("tells apart its own seat, the others, the absent and the free", () => {
    const state = membership({ 0: {}, 1: {}, 2: { connected: false } }, 1);

    const screen = presentLobby({ kind: "waiting", membership: state });

    const [first, second, third, fourth] = state.view.seats;
    expect(
      screen.teams
        .flatMap((team) => team.seats)
        .map(({ label, status }) => ({ label, status })),
    ).toEqual([
      { label: first!.label, status: "taken" },
      { label: `${second!.label} (you)`, status: "you" },
      { label: `${third!.label} (away)`, status: "away" },
      { label: "Free seat", status: "free" },
    ]);
    expect(fourth!.occupied).toBe(false);
  });

  it("marks no seat as its own for an account that holds none", () => {
    const state = membership({ 0: {} }, null);

    const screen = presentLobby({ kind: "waiting", membership: state });

    expect(screen.teams[0]!.seats[0]!.status).toBe("taken");
  });

  const FULL = { 0: { host: true }, 1: {}, 2: {}, 3: {} };
  const present = (state: LobbyMembership) =>
    presentLobby({ kind: "waiting", membership: state });

  it("offers the launch to the host only, once the room is full", () => {
    const partial = present(membership({ 0: { host: true }, 1: {} }, 0));
    const host = present(membership(FULL, 0));
    const guest = present(membership(FULL, 1));

    expect(partial.launch).toMatchObject({ enabled: false });
    expect(host.launch).toMatchObject({ enabled: true });
    expect(host.title).toBe("Ready to start");
    expect(guest.launch).toBeNull();
    expect(guest.title).toBe("Waiting for the host");
  });

  it("lets a free seat be picked only while the room waits", () => {
    const picks = (phase: LobbyPhase) =>
      present(membership({ 0: {}, 1: {} }, 0, phase))
        .teams.flatMap((team) => team.seats)
        .map((seat) => seat.selectable);

    expect(picks("waiting")).toEqual([false, false, true, true]);
    expect(picks("playing")).toEqual([false, false, false, false]);
  });

  it("names each seat by its rank, across the teams", () => {
    const screen = present(membership({ 0: {} }, 0));

    expect(
      screen.teams.map((team) => team.seats.map((seat) => seat.seat)),
    ).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it("shows who the host is", () => {
    const state = membership(FULL, 0);
    const { label } = state.view.seats[0]!;

    expect(present(state).teams[0]!.seats[0]!.label).toBe(
      `${label} (you, host)`,
    );
    expect(present(membership(FULL, 1)).teams[0]!.seats[0]!.label).toBe(
      `${label} (host)`,
    );
  });

  it("says the game starts once the room plays", () => {
    const state = membership({ 0: {}, 1: {}, 2: {}, 3: {} }, 0, "playing");

    expect(presentLobby({ kind: "waiting", membership: state }).title).toBe(
      "Game starting…",
    );
  });
});

describe("fitSeatLabel", () => {
  const seat = (name: string, notes: string) => ({
    label: `${name}${notes}`,
    notes,
  });

  it("leaves alone a label that fits", () => {
    expect(fitSeatLabel(seat("Karl", " (you, host)"), 16)).toBe(
      "Karl (you, host)",
    );
    expect(fitSeatLabel(seat("Free seat", ""), 9)).toBe("Free seat");
  });

  it("shortens the name, never what is said of the seat", () => {
    expect(fitSeatLabel(seat("Password123?", " (you, away, host)"), 24)).toBe(
      "Passw… (you, away, host)",
    );
    expect(fitSeatLabel(seat("A very long display name", ""), 10)).toBe(
      "A very lo…",
    );
  });

  it("cuts the whole label when not even the name has room", () => {
    const fitted = fitSeatLabel(seat("Karl", " (you, away, host)"), 12);

    expect(fitted).toBe("Karl (you, …");
    expect(fitted).toHaveLength(12);
  });
});
