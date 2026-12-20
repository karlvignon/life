import { describe, expect, it } from "vitest";
import {
  validateBehaviorDefinition,
  type DegreeDamageBehaviorDefinition,
} from "../Definitions/BehaviorDefinition";
import { weatherLifeDelta } from "./WeatherEffects";

const damage = (
  kind: DegreeDamageBehaviorDefinition["kind"],
): DegreeDamageBehaviorDefinition => ({
  id: "test-degree-damage",
  kind,
  inheritableScore: 0,
  thresholdDegrees: 25,
  every: 10,
  lifeLoss: 4,
});

const at = (degrees: number) => ({ degrees, windStrength: 0 });

describe("weatherLifeDelta", () => {
  it("min-degree-damage hurts strictly below the threshold", () => {
    const definition = damage("weather.min-degree-damage");
    expect(weatherLifeDelta(definition, at(24), 10)).toBe(-4);
    expect(weatherLifeDelta(definition, at(25), 10)).toBe(0);
    expect(weatherLifeDelta(definition, at(26), 10)).toBe(0);
  });

  it("max-degree-damage hurts strictly above the threshold", () => {
    const definition = damage("weather.max-degree-damage");
    expect(weatherLifeDelta(definition, at(26), 10)).toBe(-4);
    expect(weatherLifeDelta(definition, at(25), 10)).toBe(0);
    expect(weatherLifeDelta(definition, at(24), 10)).toBe(0);
  });

  it.each(["weather.min-degree-damage", "weather.max-degree-damage"] as const)(
    "%s only applies every `every` cycles",
    (kind) => {
      const degrees = kind === "weather.min-degree-damage" ? 0 : 50;
      expect(weatherLifeDelta(damage(kind), at(degrees), 9)).toBe(0);
      expect(weatherLifeDelta(damage(kind), at(degrees), 20)).toBe(-4);
    },
  );

  it("ignores behaviors that are not weather rules", () => {
    expect(
      weatherLifeDelta(
        { id: "seed-range", kind: "cell.passive", inheritableScore: 0 },
        at(0),
        10,
      ),
    ).toBe(0);
  });
});

describe("degree damage validation", () => {
  it.each(["weather.min-degree-damage", "weather.max-degree-damage"] as const)(
    "%s rejects invalid threshold, interval and life loss",
    (kind) => {
      expect(() => validateBehaviorDefinition(damage(kind))).not.toThrow();
      expect(() =>
        validateBehaviorDefinition({ ...damage(kind), thresholdDegrees: NaN }),
      ).toThrow(RangeError);
      expect(() =>
        validateBehaviorDefinition({ ...damage(kind), every: 0 }),
      ).toThrow(RangeError);
      expect(() =>
        validateBehaviorDefinition({ ...damage(kind), lifeLoss: -1 }),
      ).toThrow(RangeError);
    },
  );
});
