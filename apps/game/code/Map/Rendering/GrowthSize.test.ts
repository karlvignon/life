import { describe, expect, it } from "vitest";
import { growthInset } from "./GrowthSize";

describe("growthInset", () => {
  it("fills the whole cell once grown", () => {
    expect(growthInset(16, 1)).toBe(0);
    expect(growthInset(16, 1.3)).toBe(0);
  });

  it("keeps the square centred and proportional to the growth", () => {
    // Côté du carré = 16 - 2 × marge.
    expect(growthInset(16, 0.75)).toBe(2);
    expect(growthInset(16, 0.5)).toBe(4);
    expect(growthInset(16, 0.25)).toBe(6);
  });

  it("always leaves a margin while the cell is growing", () => {
    expect(growthInset(16, 0.99)).toBe(1);
  });

  it("always shows the cell, even just born", () => {
    expect(growthInset(16, 0.01)).toBe(7);
    expect(growthInset(16, 0)).toBe(7);
    expect(growthInset(3, 0.1)).toBe(1);
  });

  it("draws a full cell when there is no room to shrink it", () => {
    expect(growthInset(2, 0.5)).toBe(0);
    expect(growthInset(16, Number.NaN)).toBe(0);
  });
});
