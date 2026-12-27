import { describe, expect, it } from "vitest";
import { seatLabelOf } from "@/shared/content/lobby";
import {
  DEFAULT_LOBBY_CONFIG,
  seatCount,
  type LobbyConfig,
} from "@/shared/content/lobbyConfig";
import { Seats } from "./Seats";

const CONFIG: LobbyConfig = {
  ...DEFAULT_LOBBY_CONFIG,
  teamCount: 2,
  playersPerTeam: 2,
};
const SEAT_COUNT = seatCount(CONFIG);
const accounts = Array.from({ length: SEAT_COUNT }, (_, index) => `a${index}`);

const taken = (seats: Seats) =>
  seats.view.filter((seat) => seat.occupied).length;

/** Assoit un compte sous un pseudo tiré de son identifiant. */
const take = (seats: Seats, accountId: string, wanted?: number) =>
  seats.take(accountId, `name of ${accountId}`, wanted);

describe("Seats", () => {
  it("starts with one free seat per player of the roster", () => {
    const seats = new Seats(CONFIG);

    expect(seats.view).toHaveLength(SEAT_COUNT);
    expect(taken(seats)).toBe(0);
    expect(seats.hostId).toBeNull();
    expect(seats.accounts).toEqual([]);
    expect(
      seats.view.every(
        (seat) => !seat.occupied && !seat.connected && seat.playerId === "",
      ),
    ).toBe(true);
  });

  it("splits its seats between the teams, in roster order", () => {
    const seats = new Seats(CONFIG);
    const teams = seats.view.map((seat) => seat.teamId);

    expect(new Set(teams).size).toBe(CONFIG.teamCount);
    expect(teams).toEqual([teams[0], teams[0], teams[2], teams[2]]);
  });

  it("gives each account the first free seat, in roster order", () => {
    const seats = new Seats(CONFIG);

    expect(accounts.map((account) => take(seats, account))).toEqual(
      accounts.map((_, index) => index),
    );
    expect(taken(seats)).toBe(SEAT_COUNT);
    expect(seats.accounts).toEqual(accounts);
    expect(seats.view.every((seat) => seat.occupied && seat.connected)).toBe(
      true,
    );
  });

  it("shows who holds a seat, under the name it came with", () => {
    const seats = new Seats(CONFIG);

    take(seats, "ada");

    expect(seats.view[0]).toMatchObject({
      playerId: "ada",
      label: "name of ada",
    });
    expect(seats.view[1]).toMatchObject({
      playerId: "",
      label: seatLabelOf(1),
    });
  });

  it("refuses an account when every seat is taken", () => {
    const seats = new Seats(CONFIG);
    accounts.forEach((account) => take(seats, account));

    expect(take(seats, "late")).toBeNull();
    expect(seats.seatOf("late")).toBeNull();
  });

  it("keeps the seat of an account that asks twice", () => {
    const seats = new Seats(CONFIG);

    expect(take(seats, "a")).toBe(take(seats, "a"));
    expect(taken(seats)).toBe(1);
  });

  it("frees a released seat for the next account", () => {
    const seats = new Seats(CONFIG);
    const first = take(seats, "a");
    take(seats, "b");

    seats.release("a");

    expect(seats.seatOf("a")).toBeNull();
    expect(taken(seats)).toBe(1);
    expect(seats.view[0]).toMatchObject({
      playerId: "",
      label: seatLabelOf(0),
    });
    expect(take(seats, "c")).toBe(first);
  });

  it("keeps the seat of an account that is away", () => {
    const seats = new Seats(CONFIG);
    const seat = take(seats, "a");

    seats.setConnected("a", false);

    expect(seats.seatOf("a")).toBe(seat);
    expect(seats.view[0]).toMatchObject({ occupied: true, connected: false });
    expect(take(seats, "b")).not.toBe(seat);

    seats.setConnected("a", true);
    expect(seats.view[0]).toMatchObject({ occupied: true, connected: true });
  });

  it("makes the longest present account the host", () => {
    const seats = new Seats(CONFIG);
    const hosts = () =>
      seats.view.filter((seat) => seat.host).map((seat) => seat.playerId);
    expect(hosts()).toEqual([]);

    take(seats, "a");
    take(seats, "b");
    take(seats, "c");
    expect(seats.hostId).toBe("a");
    expect(hosts()).toEqual(["a"]);

    // Le départ de l'hôte passe la main au suivant ; un nouveau venu, même
    // assis à sa place, n'en hérite pas.
    seats.release("a");
    take(seats, "d");
    expect(seats.hostId).toBe("b");
    expect(hosts()).toEqual(["b"]);
  });

  it("gives an account the seat it chose, or none", () => {
    const seats = new Seats(CONFIG);

    expect(take(seats, "a", 2)).toBe(2);
    expect(take(seats, "b", 2)).toBeNull();
    expect(take(seats, "b", SEAT_COUNT)).toBeNull();
    expect(take(seats, "b", -1)).toBeNull();
    expect(seats.seatOf("b")).toBeNull();
    expect(take(seats, "b")).toBe(0);
  });

  it("moves an account to a free seat without changing the host", () => {
    const seats = new Seats(CONFIG);
    take(seats, "a");
    take(seats, "b");

    expect(take(seats, "a", 1)).toBeNull();
    expect(seats.seatOf("a")).toBe(0);

    expect(take(seats, "a", 2)).toBe(2);
    expect(seats.hostId).toBe("a");
    expect(taken(seats)).toBe(2);
    expect(seats.view[0]).toMatchObject({ occupied: false, connected: false });
    expect(seats.view[2]).toMatchObject({
      occupied: true,
      host: true,
      playerId: "a",
    });
  });

  it("ignores an account without a seat", () => {
    const seats = new Seats(CONFIG);
    const before = seats.view;

    seats.release("ghost");
    seats.setConnected("ghost", true);

    expect(seats.view).toEqual(before);
  });

  it("hands out a view that cannot change the seats", () => {
    const seats = new Seats(CONFIG);

    seats.view.length = 0;

    expect(seats.view).toHaveLength(SEAT_COUNT);
  });
});

describe("Seats — moving", () => {
  it("moves a seated account under the name it came with", () => {
    const seats = new Seats(CONFIG);
    take(seats, "a");

    expect(seats.move("a", 3)).toBe(3);

    expect(seats.view[3]).toMatchObject({
      playerId: "a",
      label: "name of a",
    });
    expect(seats.view[0]).toMatchObject({ playerId: "", occupied: false });
  });

  it("moves nobody to a taken seat, nor an account without a seat", () => {
    const seats = new Seats(CONFIG);
    take(seats, "a");
    take(seats, "b");
    const before = seats.view;

    expect(seats.move("a", 1)).toBeNull();
    expect(seats.move("ghost", 2)).toBeNull();

    expect(seats.view).toEqual(before);
  });
});
