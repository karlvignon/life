import { describe, expect, it } from "vitest";
import { BLUE_TEAM_ID } from "@/shared/content/roster";
import { createPlayer } from "./player";
import { canAfford, recoverStamina, spendStamina } from "./stamina";

const MAXIMUM = 100;

const playerWith = (initialStamina: number) =>
  createPlayer(
    "a",
    { teamId: BLUE_TEAM_ID, maximumStamina: MAXIMUM, initialStamina },
    [],
  );

describe("stamina rules", () => {
  it("affords a cost up to the current reserve", () => {
    const player = playerWith(30);

    expect(canAfford(player, 30)).toBe(true);
    expect(canAfford(player, 31)).toBe(false);
    expect(canAfford(player, 0)).toBe(true);
  });

  it("recovers up to the maximum and rejects invalid amounts", () => {
    const player = playerWith(MAXIMUM - 10);
    recoverStamina(player, 25);
    expect(player.stamina).toBe(MAXIMUM);
  });

  it("recovers up to the maximum and rejects invalid amounts (invalid amounts)", () => {
    const player = playerWith(MAXIMUM - 10);

    expect(() => recoverStamina(player, -1)).toThrow(RangeError);
    expect(() => spendStamina(player, Number.NaN)).toThrow(RangeError);
  });
});

describe("stamina ledger", () => {
  it("debits an affordable cost exactly once", () => {
    const player = playerWith(30);

    expect(canAfford(player, 20)).toBe(true);
    expect(player.stamina).toBe(30);
    spendStamina(player, 20);

    expect(player.stamina).toBe(10);
  });

  it("refuses what the player cannot pay and leaves the reserve intact", () => {
    const player = playerWith(30);

    expect(canAfford(player, 31)).toBe(false);

    expect(player.stamina).toBe(30);
  });

  it("sees an earlier spend of the same phase", () => {
    const player = playerWith(30);

    spendStamina(player, 20);
    expect(canAfford(player, 20)).toBe(false);

    expect(player.stamina).toBe(10);
  });

  it.each([
    ["a negative cost", -1],
    ["a cost that is not a number", Number.NaN],
    ["an infinite cost", Number.POSITIVE_INFINITY],
  ])("refuses %s without throwing", (_label, cost) => {
    const player = playerWith(30);

    expect(canAfford(player, cost)).toBe(false);

    expect(player.stamina).toBe(30);
  });
});
