import { lifeRatioOf } from "@/client/code/Map/Utilities/RenderState";
import { describe, expect, it } from "vitest";
import { lifeGaugeHeight, spentLifeColor } from "./LifeGauge";

describe("lifeGaugeHeight", () => {
  it("fills the whole cell at full life and nothing at zero", () => {
    expect(lifeGaugeHeight(16, 1)).toBe(16);
    expect(lifeGaugeHeight(16, 0)).toBe(0);
  });

  it("is proportional to the remaining life", () => {
    expect(lifeGaugeHeight(16, 0.5)).toBe(8);
    expect(lifeGaugeHeight(16, 0.25)).toBe(4);
    expect(lifeGaugeHeight(16, 0.8)).toBe(13);
  });

  it("always shows a wound, even a tiny one", () => {
    expect(lifeGaugeHeight(16, 0.99)).toBe(15);
  });

  it("always shows some life while the cell is alive", () => {
    expect(lifeGaugeHeight(16, 0.01)).toBe(1);
  });

  it("tolerates out-of-range ratios", () => {
    expect(lifeGaugeHeight(16, 1.4)).toBe(16);
    expect(lifeGaugeHeight(16, -0.2)).toBe(0);
    expect(lifeGaugeHeight(16, Number.NaN)).toBe(0);
  });
});

describe("spentLifeColor", () => {
  it("darkens each channel and keeps the hue", () => {
    expect(spentLifeColor(0xffffff)).toBe(0x737373);
    expect(spentLifeColor(0x000000)).toBe(0x000000);
    // Rose vif de Flora → rose foncé.
    expect(spentLifeColor(0xec4899)).toBe(0x6a2045);
  });
});

describe("lifeRatioOf", () => {
  it("divides life by maximum life, clamped to [0, 1]", () => {
    expect(lifeRatioOf(50, 100)).toBe(0.5);
    expect(lifeRatioOf(100, 100)).toBe(1);
    expect(lifeRatioOf(130, 100)).toBe(1);
    expect(lifeRatioOf(-5, 100)).toBe(0);
  });

  it("is zero without a valid maximum", () => {
    expect(lifeRatioOf(10, 0)).toBe(0);
    expect(lifeRatioOf(10, Number.NaN)).toBe(0);
  });
});
