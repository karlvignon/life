import { describe, expect, it } from "vitest";
import { growthRatio } from "@/shared/content/growth";
import { GrowthAnimation, type GrowthStep } from "./GrowthAnimation";

const TILE = 7;
const GROWTH_CYCLES = 3;

function stepAt(age: number): GrowthStep {
  return {
    growthRatio: growthRatio(age, GROWTH_CYCLES),
    nextGrowthRatio: growthRatio(age + 1, GROWTH_CYCLES),
  };
}

/** Fait passer ce temps ; rend la part annoncée pour la case, s'il y en a. */
function advance(growth: GrowthAnimation, cycles: number): number | undefined {
  let drawn: number | undefined;
  growth.advance(cycles, (index, ratio) => {
    if (index === TILE) drawn = ratio;
  });
  return drawn;
}

describe("GrowthAnimation", () => {
  it("grows by small steps only, and is adult when the plant becomes adult", () => {
    const growth = new GrowthAnimation();
    const FRAMES = 20;
    let drawn = growth.update(TILE, stepAt(0));
    expect(drawn).toBe(0);

    for (let age = 0; age < GROWTH_CYCLES; age += 1) {
      expect(growth.update(TILE, stepAt(age))).toBe(drawn);
      for (let frame = 0; frame < FRAMES; frame += 1) {
        const next = advance(growth, 1 / FRAMES) ?? drawn;
        expect(next).toBeGreaterThanOrEqual(drawn);
        expect(next - drawn).toBeLessThan(0.03);
        drawn = next;
      }
      expect(drawn).toBeCloseTo(growthRatio(age + 1, GROWTH_CYCLES), 5);
    }

    expect(drawn).toBeCloseTo(1, 5);
    growth.update(TILE, stepAt(GROWTH_CYCLES));
    advance(growth, 1);
    expect(growth.movingCount).toBe(0);
    expect(advance(growth, 1)).toBeUndefined();
  });

  it("does not jump when a cycle comes early or late", () => {
    const growth = new GrowthAnimation();
    growth.update(TILE, stepAt(0), true);
    advance(growth, 0.6);
    // En avance : elle repart d'où elle est.
    expect(growth.update(TILE, stepAt(1))).toBeCloseTo(0.4);
    expect(advance(growth, 0.5)).toBeCloseTo(0.575);
    // En retard : elle attend à la taille du cycle suivant.
    expect(advance(growth, 3)).toBe(0.75);
    expect(advance(growth, 3)).toBeUndefined();
  });

  it("goes on when the same cycle is received again", () => {
    const growth = new GrowthAnimation();
    growth.update(TILE, stepAt(1), true);
    advance(growth, 0.5);

    expect(growth.update(TILE, stepAt(1))).toBeCloseTo(0.625);
    expect(advance(growth, 0.5)).toBe(0.75);
  });

  it("stands still while no time passes", () => {
    const growth = new GrowthAnimation();
    growth.update(TILE, stepAt(0));

    for (const cycles of [0, -1, Number.NaN]) {
      expect(advance(growth, cycles)).toBeUndefined();
    }
    expect(growth.movingCount).toBe(1);
  });

  it("shows at once a plant that is adult on arrival", () => {
    const growth = new GrowthAnimation();
    expect(growth.update(TILE, { growthRatio: 1, nextGrowthRatio: 1 })).toBe(1);
    expect(growth.movingCount).toBe(0);
  });

  it("starts over when a younger plant takes the tile", () => {
    const growth = new GrowthAnimation();
    growth.update(TILE, stepAt(2), true);
    advance(growth, 0.5);

    expect(growth.update(TILE, stepAt(0))).toBe(0);
    expect(advance(growth, 1)).toBe(0.5);
  });

  it("forgets the plants removed or not retained", () => {
    const growth = new GrowthAnimation();
    for (const index of [1, 2, 3]) growth.update(index, stepAt(1), true);

    growth.remove(1);
    growth.retain(new Set([3]));

    expect(growth.movingCount).toBe(1);
    expect(growth.update(1, stepAt(1))).toBe(0);
    expect(growth.update(2, stepAt(1))).toBe(0);
    expect(growth.update(3, stepAt(1))).toBe(0.5);
  });
});
