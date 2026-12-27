import { describe, expect, it } from "vitest";
import { DEFAULT_LOBBY_CONFIG } from "@/shared/content/lobbyConfig";
import {
  emptySeats,
  type LobbyPhase,
  type LobbyView,
} from "@/shared/content/lobby";
import { literal, message } from "../../Core/I18n/Message";
import { LOBBIES_PER_PAGE, presentBrowser } from "./LobbyBrowserPresentation";

const CONFIG = { ...DEFAULT_LOBBY_CONFIG, teamCount: 2, playersPerTeam: 1 };

/** Un lobby dont les `taken` premières places sont prises, chacune par un compte. */
function lobby(roomId: string, phase: LobbyPhase, taken: number): LobbyView {
  const seats = emptySeats(CONFIG).map((seat, index) =>
    index < taken
      ? {
          ...seat,
          playerId: `${roomId}-account-${index}`,
          occupied: true,
          connected: true,
        }
      : seat,
  );
  return { roomId, phase, config: CONFIG, seats };
}

const picks = (detail: {
  teams: ReadonlyArray<{ seats: ReadonlyArray<{ selectable: boolean }> }>;
}) => detail.teams.flatMap((team) => team.seats.map((seat) => seat.selectable));

describe("presentBrowser", () => {
  it("tells the state and the room left of each lobby, open ones first", () => {
    const { rows, subtitle } = presentBrowser(
      [
        lobby("live", "playing", 2),
        lobby("full", "waiting", 2),
        lobby("wait", "waiting", 1),
      ],
      null,
      0,
    );

    const waiting = message("lobby:browser.state.waiting");
    const full = message("lobby:browser.seatsFull", { taken: 2, total: 2 });
    expect(rows).toEqual([
      {
        roomId: "wait",
        name: message("lobby:browser.lobbyName", { id: "wait" }),
        state: waiting,
        seats: message("lobby:browser.seats", { taken: 1, total: 2 }),
        joinable: true,
        selected: false,
      },
      {
        roomId: "live",
        name: message("lobby:browser.lobbyName", { id: "live" }),
        state: message("lobby:browser.state.playing"),
        seats: full,
        joinable: false,
        selected: false,
      },
      {
        roomId: "full",
        name: message("lobby:browser.lobbyName", { id: "full" }),
        state: waiting,
        seats: full,
        joinable: false,
        selected: false,
      },
    ]);
    expect(subtitle).toEqual(
      message("lobby:browser.summary", { open: 3, joinable: 1 }),
    );
  });

  it("shows the seats of the selected lobby, the free ones to pick", () => {
    const { detail, rows } = presentBrowser(
      [lobby("a", "waiting", 2), lobby("b", "waiting", 1)],
      "b",
      0,
    );

    expect(rows.map((row) => row.selected)).toEqual([true, false]);
    expect(detail).toMatchObject({
      name: message("lobby:browser.lobbyName", { id: "b" }),
      hint: message("lobby:browser.hint.free"),
    });
    expect(picks(detail!)).toEqual([false, true]);
  });

  it("keeps a running game closed to an account that does not play it", () => {
    const live = lobby("live", "playing", 2);
    // Son joueur est parti : sa place l'attend, elle n'est pas libre.
    const away = {
      ...live,
      seats: live.seats.map((seat, index) =>
        index === 1 ? { ...seat, connected: false } : seat,
      ),
    };

    const { detail, rows } = presentBrowser([away], "live", 0, "someone-else");

    expect(rows).toMatchObject([{ joinable: false }]);
    expect(detail!.hint).toEqual(message("lobby:browser.hint.playing"));
    expect(picks(detail!)).toEqual([false, false]);
  });

  it("lets an account back into the game it plays, at its own seat", () => {
    const mine = lobby("mine", "playing", 2);
    const me = mine.seats[1]!.playerId;

    const { detail, rows, subtitle } = presentBrowser(
      [lobby("wait", "waiting", 1), mine],
      "mine",
      0,
      me,
    );

    // Sa partie d'abord.
    expect(rows).toMatchObject([
      { roomId: "mine", joinable: true },
      { roomId: "wait", joinable: true },
    ]);
    expect(subtitle).toEqual(
      message("lobby:browser.summary", { open: 2, joinable: 2 }),
    );
    expect(detail!.hint).toEqual(message("lobby:browser.hint.own"));
    expect(picks(detail!)).toEqual([false, true]);
    expect(detail!.teams.flatMap((team) => team.seats)[1]).toMatchObject({
      seat: 1,
      status: "you",
    });
  });

  it("tells an account it left the game its seat still waits in", () => {
    const live = lobby("mine", "playing", 2);
    const me = live.seats[1]!.playerId;
    const mine = {
      ...live,
      seats: live.seats.map((seat, index) =>
        index === 1 ? { ...seat, connected: false } : seat,
      ),
    };

    const { detail, rows } = presentBrowser([mine], "mine", 0, me);

    // Il n'y est plus, et le voit ; sa place reste à prendre par lui seul.
    expect(rows).toMatchObject([
      { state: message("lobby:browser.state.left"), joinable: true },
    ]);
    expect(detail!.hint).toEqual(message("lobby:browser.hint.left"));
    expect(picks(detail!)).toEqual([false, true]);
    expect(detail!.teams.flatMap((team) => team.seats)[1]).toMatchObject({
      name: literal(mine.seats[1]!.label),
      notes: [message("lobby:seat.note.you"), message("lobby:seat.note.away")],
      status: "you",
    });
    // Pour un autre compte, c'est une partie en cours comme une autre.
    expect(
      presentBrowser([mine], "mine", 0, "someone-else").rows,
    ).toMatchObject([
      { state: message("lobby:browser.state.playing"), joinable: false },
    ]);
  });

  it("forgets a selected lobby that closed", () => {
    expect(presentBrowser([], "gone", 0).detail).toBeNull();
  });

  it("invites to create a lobby when there is none", () => {
    expect(presentBrowser([], null, 0).subtitle).toEqual(
      message("lobby:browser.empty"),
    );
  });

  it("says a waiting lobby is full to an account that cannot enter it", () => {
    const { detail } = presentBrowser([lobby("full", "waiting", 2)], "full", 0);

    expect(detail!.hint).toEqual(message("lobby:browser.hint.full"));
  });

  it("pages a long list, and stays within it when it shrinks", () => {
    const many = Array.from({ length: LOBBIES_PER_PAGE + 1 }, (_, index) =>
      lobby(`room-${index}`, "waiting", 1),
    );

    expect(presentBrowser(many, null, 1)).toMatchObject({
      page: 1,
      pageCount: 2,
      rows: [{ roomId: `room-${LOBBIES_PER_PAGE}` }],
    });
    expect(presentBrowser(many.slice(1), null, 1)).toMatchObject({
      page: 0,
      pageCount: 1,
    });
  });
});
