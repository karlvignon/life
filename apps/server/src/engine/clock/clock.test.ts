import { beforeEach, describe, expect, it } from "vitest";
import {
  consumeDueSteps,
  createClock,
  resolveSpeedBounds,
  type ClockState,
} from "./clock";

describe("consumeDueSteps", () => {
  let clock: ClockState;
  /** Change la vitesse en vigueur, comme le fait la commande de vitesse. */
  const at = (stepsPerSecond: number): ClockState => {
    clock.stepsPerSecond = stepsPerSecond;
    return clock;
  };

  beforeEach(() => {
    clock = createClock(resolveSpeedBounds());
  });

  it("produces due steps from elapsed simulation time", () => {
    expect(consumeDueSteps(at(4), 249, 10)).toBe(0);
    expect(consumeDueSteps(at(4), 1, 10)).toBe(1);
    expect(consumeDueSteps(at(4), 500, 10)).toBe(2);
  });

  it("produces at most one step per call by default", () => {
    expect(consumeDueSteps(at(4), 1_000)).toBe(1);
  });

  it("caps catch-up work and drops the delay beyond one step", () => {
    expect(consumeDueSteps(at(10), 10_000, 3)).toBe(3);
    expect(consumeDueSteps(at(10), 0, 3)).toBe(1);
    expect(consumeDueSteps(at(10), 0, 3)).toBe(0);
  });

  it("does not accumulate steps while paused", () => {
    expect(consumeDueSteps(at(0), 10_000)).toBe(0);
    expect(consumeDueSteps(at(10), 99)).toBe(0);
    expect(consumeDueSteps(at(10), 1)).toBe(1);
  });

  it("validates simulation timing inputs", () => {
    expect(() => consumeDueSteps(at(1), -1)).toThrow(RangeError);
    expect(() => consumeDueSteps(at(1), 1, 0)).toThrow(RangeError);
  });

  it("validates simulation timing inputs (negative speed)", () => {
    expect(() => consumeDueSteps(at(-1), 1)).toThrow(RangeError);
  });
});
