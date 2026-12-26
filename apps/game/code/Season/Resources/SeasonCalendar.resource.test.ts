import { describe, expect, it } from "vitest";
import type { SeasonWeatherSnapshot } from "@/server/src/content/weather";
import { SeasonCalendar } from "./SeasonCalendar.resource";

describe("SeasonCalendar", () => {
  const seasons = [
    { name: "Spring", windStrengthRange: [1, 2], degreeRange: [10, 15] },
    { name: "Summer", windStrengthRange: [0, 1], degreeRange: [20, 30] },
    { name: "Autumn", windStrengthRange: [2, 4], degreeRange: [8, 18] },
    { name: "Winter", windStrengthRange: [3, 6], degreeRange: [-5, 5] },
  ] satisfies ReadonlyArray<SeasonWeatherSnapshot>;

  it("selects a season from the current cycle", () => {
    const model = new SeasonCalendar(seasons, 10);

    expect(model.getCurrentSeason(0)).toEqual(seasons[0]);
    expect(model.getCurrentSeason(9)).toEqual(seasons[0]);
    expect(model.getCurrentSeason(10)).toEqual(seasons[1]);
    expect(model.getCurrentSeason(30)).toEqual(seasons[3]);
  });

  it("loops back to the first season after a complete year", () => {
    const model = new SeasonCalendar(seasons, 10);

    expect(model.getCurrentSeason(40)).toEqual(seasons[0]);
    expect(model.getCycleInCurrentSeason(40)).toBe(0);
  });

  it("computes the transition of any cycle without internal state", () => {
    const model = new SeasonCalendar(seasons, 10);

    expect(model.transitionAt(2)).toMatchObject({
      currentCycle: 2,
      currentSeason: seasons[0],
      nextSeason: seasons[1],
      progress: 0.2,
    });
    expect(model.transitionAt(2)).toEqual(model.transitionAt(2));
    expect(Object.isFrozen(model.transitionAt(2))).toBe(true);
  });

  it("exposes immutable season ranges", () => {
    const model = new SeasonCalendar(
      [
        {
          name: "Spring",
          windStrengthRange: [1, 3],
          degreeRange: [10, 20],
        },
      ],
      10,
    );
    const spring = model.getCurrentSeason(0);

    expect(spring.windStrengthRange).toEqual([1, 3]);
    expect(spring.degreeRange).toEqual([10, 20]);
    expect(Object.isFrozen(spring)).toBe(true);
    expect(Object.isFrozen(spring.windStrengthRange)).toBe(true);
    expect(Object.isFrozen(spring.degreeRange)).toBe(true);
  });

  it("rejects invalid configuration and cycles", () => {
    expect(() => new SeasonCalendar([], 10)).toThrow(RangeError);
    expect(() => new SeasonCalendar(seasons, 0)).toThrow(RangeError);
    expect(
      () =>
        new SeasonCalendar([
          {
            name: "Spring",
            windStrengthRange: [3, 1],
            degreeRange: [10, 20],
          },
        ]),
    ).toThrow(RangeError);

    const model = new SeasonCalendar(seasons, 10);
    expect(() => model.getCurrentSeason(-1)).toThrow(RangeError);
    expect(() => model.getCurrentSeason(1.5)).toThrow(RangeError);
  });
});
