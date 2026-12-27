import { describe, expect, it } from "vitest";
import type { SeasonWeatherSnapshot } from "@/shared/content/weather";
import { resolveSeasonRules, transitionAt } from "./season";

describe("season calendar", () => {
  const seasons = [
    { name: "Spring", windStrengthRange: [1, 2], degreeRange: [10, 15] },
    { name: "Summer", windStrengthRange: [0, 1], degreeRange: [20, 30] },
    { name: "Autumn", windStrengthRange: [2, 4], degreeRange: [8, 18] },
    { name: "Winter", windStrengthRange: [3, 6], degreeRange: [-5, 5] },
  ] satisfies ReadonlyArray<SeasonWeatherSnapshot>;
  const calendar = (seasonDurationInCycles = 10) =>
    resolveSeasonRules({ seasons, seasonDurationInCycles });

  it("selects a season from the current cycle", () => {
    const rules = calendar();

    expect(transitionAt(rules, 0).currentSeason).toEqual(seasons[0]);
    expect(transitionAt(rules, 9).currentSeason).toEqual(seasons[0]);
    expect(transitionAt(rules, 10).currentSeason).toEqual(seasons[1]);
    expect(transitionAt(rules, 30).currentSeason).toEqual(seasons[3]);
  });

  it("loops back to the first season after a complete year", () => {
    const rules = calendar();

    expect(transitionAt(rules, 40).currentSeason).toEqual(seasons[0]);
    // Premier cycle de la saison : aucun avancement vers la suivante.
    expect(transitionAt(rules, 40).progress).toBe(0);
  });

  it("computes the transition of any cycle without internal state", () => {
    const rules = calendar();

    expect(transitionAt(rules, 2)).toMatchObject({
      currentCycle: 2,
      currentSeason: seasons[0],
      nextSeason: seasons[1],
      progress: 0.2,
    });
    expect(transitionAt(rules, 2)).toEqual(transitionAt(rules, 2));
  });

  it("exposes the ranges of its seasons", () => {
    const rules = resolveSeasonRules({
      seasons: [
        {
          name: "Spring",
          windStrengthRange: [1, 3],
          degreeRange: [10, 20],
        },
      ],
      seasonDurationInCycles: 10,
    });
    const spring = transitionAt(rules, 0).currentSeason;

    expect(spring.windStrengthRange).toEqual([1, 3]);
    expect(spring.degreeRange).toEqual([10, 20]);
  });

  it("rejects invalid configuration and cycles", () => {
    expect(() =>
      resolveSeasonRules({ seasons: [], seasonDurationInCycles: 10 }),
    ).toThrow(RangeError);
    expect(() => calendar(0)).toThrow(RangeError);
    expect(() =>
      resolveSeasonRules({
        seasons: [
          {
            name: "Spring",
            windStrengthRange: [3, 1],
            degreeRange: [10, 20],
          },
        ],
      }),
    ).toThrow(RangeError);

    const rules = calendar();
    expect(() => transitionAt(rules, -1)).toThrow(RangeError);
    expect(() => transitionAt(rules, 1.5)).toThrow(RangeError);
  });
});
