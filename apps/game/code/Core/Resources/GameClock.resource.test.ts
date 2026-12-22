import { beforeEach, describe, expect, it } from "vitest";
import { GameClock } from "./GameClock.resource";

describe("GameClock", () => {
  let clock: GameClock;

  beforeEach(() => {
    clock = new GameClock();
  });

  it("produces due steps from elapsed simulation time", () => {
    expect(clock.consumeDueSteps(249, 4, 10)).toBe(0);
    expect(clock.consumeDueSteps(1, 4, 10)).toBe(1);
    expect(clock.consumeDueSteps(500, 4, 10)).toBe(2);
  });

  it("produces at most one step per call by default", () => {
    expect(clock.consumeDueSteps(1_000, 4)).toBe(1);
  });

  it("caps catch-up work and drops the delay beyond one step", () => {
    expect(clock.consumeDueSteps(10_000, 10, 3)).toBe(3);
    expect(clock.consumeDueSteps(0, 10, 3)).toBe(1);
    expect(clock.consumeDueSteps(0, 10, 3)).toBe(0);
  });

  it("does not accumulate steps while paused", () => {
    expect(clock.consumeDueSteps(10_000, 0)).toBe(0);
    expect(clock.consumeDueSteps(99, 10)).toBe(0);
    expect(clock.consumeDueSteps(1, 10)).toBe(1);
  });

  it("validates simulation timing inputs", () => {
    expect(() => clock.consumeDueSteps(-1, 1)).toThrow(RangeError);
    expect(() => clock.consumeDueSteps(1, -1)).toThrow(RangeError);
    expect(() => clock.consumeDueSteps(1, 1, 0)).toThrow(RangeError);
  });
});
