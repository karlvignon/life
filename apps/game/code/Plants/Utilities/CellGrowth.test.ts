import { describe, expect, it } from "vitest";
import { growthAge, growthRatio, isGrown } from "@/server/src/content/growth";
import { behaviorsActive, effectiveReproductionPoints } from "./CellGrowth";

describe("growth", () => {
  it("counts the cycles since a cell appeared", () => {
    expect(growthAge(4, 4)).toBe(0);
    expect(growthAge(4, 7)).toBe(3);
    expect(growthAge(4, 2)).toBe(0);
  });

  it("is grown once the growth duration has elapsed", () => {
    expect(isGrown(2, 3)).toBe(false);
    expect(isGrown(3, 3)).toBe(true);
    expect(isGrown(0, 0)).toBe(true);
  });

  it("grows in even steps from a visible start to the adult size", () => {
    expect([0, 1, 2, 3, 4].map((age) => growthRatio(age, 3))).toEqual([
      0.25, 0.5, 0.75, 1, 1,
    ]);
    expect(growthRatio(0, 0)).toBe(1);
  });

  it("gives no reproduction points to a growing cell", () => {
    const growing = { age: 1, growthCycles: 3, ratio: 0.5, grown: false };
    const grown = { age: 3, growthCycles: 3, ratio: 1, grown: true };
    expect(effectiveReproductionPoints(growing, 10)).toBe(0);
    expect(effectiveReproductionPoints(grown, 10)).toBe(10);
  });

  it("keeps the behaviors of a growing cell without effect", () => {
    const growing = { age: 1, growthCycles: 3, ratio: 0.5, grown: false };
    const grown = { age: 3, growthCycles: 3, ratio: 1, grown: true };
    expect(behaviorsActive(growing)).toBe(false);
    expect(behaviorsActive(grown)).toBe(true);
  });
});
