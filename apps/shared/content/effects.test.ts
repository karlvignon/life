import { describe, expect, it } from "vitest";
import { splitDamage } from "./effects";

const sum = (parts: ReadonlyArray<number>): number =>
  parts.reduce((total, part) => total + part, 0);

describe("splitDamage", () => {
  it("leaves the whole hit to a target nobody guards", () => {
    expect(splitDamage(40, 0.5, [])).toEqual({ kept: 40, redirected: [] });
    expect(splitDamage(40, 0, [0.5])).toEqual({ kept: 40, redirected: [0] });
  });

  it("diverts the guarded share to a lone guardian", () => {
    expect(splitDamage(40, 0.25, [0.25])).toEqual({
      kept: 30,
      redirected: [10],
    });
  });

  it("shares the diverted part between guardians, in proportion to their weight", () => {
    const { kept, redirected } = splitDamage(60, 0.5, [0.4, 0.1]);

    expect(kept).toBe(30);
    expect(redirected[0]).toBeCloseTo(24);
    expect(redirected[1]).toBeCloseTo(6);
  });

  it("never diverts more than the hit, nor less than nothing", () => {
    expect(splitDamage(40, 3, [1])).toEqual({ kept: 0, redirected: [40] });
    expect(splitDamage(40, -1, [1])).toEqual({ kept: 40, redirected: [0] });
    expect(splitDamage(-40, 0.5, [1])).toEqual({ kept: 0, redirected: [0] });
  });

  it("gives nothing to a guardian without a positive weight", () => {
    expect(splitDamage(40, 0.5, [0, -2])).toEqual({
      kept: 40,
      redirected: [0, 0],
    });
    expect(splitDamage(40, 0.5, [-2, 1])).toEqual({
      kept: 20,
      redirected: [0, 20],
    });
  });

  it("always hands out exactly the hit", () => {
    for (const [amount, guard, weights] of [
      [37, 0.3, [0.1, 0.2]],
      [10, 0.8, [0.5, 0.5, 0.5]],
      [0.7, 0.33, [1, 3, 7]],
    ] as const) {
      const { kept, redirected } = splitDamage(amount, guard, weights);

      expect(kept + sum(redirected)).toBeCloseTo(amount, 10);
      expect(sum(redirected)).toBeCloseTo(amount * guard, 10);
    }
  });
});
