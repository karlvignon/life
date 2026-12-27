import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOBBY_CONFIG,
  type LobbyConfig,
} from "@/shared/content/lobbyConfig";
import {
  emptySeats,
  type LobbyPhase,
  type SeatView,
} from "@/shared/content/lobby";
import { contentMessage, literal, message } from "../../Core/I18n/Message";
import { translate } from "../../Core/I18n/translate";
import type { LobbyMembership } from "../Types/Matchmaker.type";
import { fitSeatLabel, joinSeatNotes, presentLobby } from "./LobbyPresentation";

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

    expect(screen.title).toEqual(message("lobby:connecting.title"));
    expect(screen.subtitle).toEqual(message("lobby:connecting.subtitle"));
    expect(screen.teams).toEqual([]);
  });

  it("says the server does not answer, and that it keeps trying", () => {
    const screen = presentLobby({ kind: "connecting", failures: 2 });

    expect(screen.title).toEqual(message("lobby:unreachable.title"));
    expect(screen.subtitle).toEqual(
      message("lobby:unreachable.subtitle", { attempt: 3 }),
    );
    expect(translate(screen.subtitle)).toContain("3");
  });

  it("says it is entering a lobby until the room tells its state", () => {
    const screen = presentLobby({ kind: "waiting", membership: null });

    expect(screen.title).toEqual(message("lobby:joining.title"));
    expect(screen.subtitle).toEqual(message("lobby:joining.subtitle"));
    expect(screen.teams).toEqual([]);
  });
});

describe("presentLobby — in a room", () => {
  it("counts the players and groups the seats by team", () => {
    const state = membership({ 0: {}, 2: {} }, 0);

    const screen = presentLobby({ kind: "waiting", membership: state });

    const seats = state.view.seats;
    expect(screen.title).toEqual(message("lobby:room.title.waiting"));
    expect(screen.subtitle).toEqual(
      message("lobby:room.players", { taken: 2, total: seats.length }),
    );
    expect(screen.teams.map(({ label, color }) => ({ label, color }))).toEqual(
      [seats[0]!, seats[2]!].map((seat) => ({
        label: contentMessage(`teams.${seat.teamId}.label`, seat.teamLabel),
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
        .map(({ name, notes, status }) => ({ name, notes, status })),
    ).toEqual([
      { name: literal(first!.label), notes: [], status: "taken" },
      {
        name: literal(second!.label),
        notes: [message("lobby:seat.note.you")],
        status: "you",
      },
      {
        name: literal(third!.label),
        notes: [message("lobby:seat.note.away")],
        status: "away",
      },
      { name: message("lobby:seat.free"), notes: [], status: "free" },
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
    expect(host.launch!.label).toEqual(message("lobby:room.launch"));
    expect(host.title).toEqual(message("lobby:room.title.ready"));
    expect(guest.launch).toBeNull();
    expect(guest.title).toEqual(message("lobby:room.title.waitingForHost"));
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
    const name = literal(state.view.seats[0]!.label);

    expect(present(state).teams[0]!.seats[0]).toMatchObject({
      name,
      notes: [message("lobby:seat.note.you"), message("lobby:seat.note.host")],
    });
    expect(present(membership(FULL, 1)).teams[0]!.seats[0]).toMatchObject({
      name,
      notes: [message("lobby:seat.note.host")],
    });
  });

  it("says the game starts once the room plays", () => {
    const state = membership({ 0: {}, 1: {}, 2: {}, 3: {} }, 0, "playing");

    expect(presentLobby({ kind: "waiting", membership: state }).title).toEqual(
      message("lobby:room.title.starting"),
    );
  });
});

describe("joinSeatNotes", () => {
  it("puts what is said of a seat after its name, or nothing", () => {
    expect(joinSeatNotes(["you", "host"])).toBe(" (you, host)");
    expect(joinSeatNotes(["away"])).toBe(" (away)");
    expect(joinSeatNotes([])).toBe("");
  });
});

describe("fitSeatLabel", () => {
  it("leaves alone a label that fits", () => {
    expect(fitSeatLabel("Karl", " (you, host)", 16)).toBe("Karl (you, host)");
    expect(fitSeatLabel("Free seat", "", 9)).toBe("Free seat");
  });

  it("shortens the name, never what is said of the seat", () => {
    expect(fitSeatLabel("Password123?", " (you, away, host)", 24)).toBe(
      "Passw… (you, away, host)",
    );
    expect(fitSeatLabel("A very long display name", "", 10)).toBe("A very lo…");
  });

  it("cuts the whole label when not even the name has room", () => {
    const fitted = fitSeatLabel("Karl", " (you, away, host)", 12);

    expect(fitted).toBe("Karl (you, …");
    expect(fitted).toHaveLength(12);
  });
});
