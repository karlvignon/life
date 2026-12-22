import { describe, expect, it } from "vitest";
import { DevUIMetrics } from "./DevUIMetrics.resource";

describe("DevUIMetrics", () => {
  it("rounds the measured FPS", () => {
    const metrics = new DevUIMetrics();

    metrics.setFps(59.6);

    expect(metrics.getFps()).toBe(60);
  });

  it("falls back to zero for invalid FPS values", () => {
    const metrics = new DevUIMetrics();

    metrics.setFps(Number.NaN);

    expect(metrics.getFps()).toBe(0);
  });

  it("averages render times over the configured sample window", () => {
    const metrics = new DevUIMetrics(3);

    metrics.addRenderTime(1);
    metrics.addRenderTime(2);
    metrics.addRenderTime(3);

    expect(metrics.getAverageRenderTimeMs()).toBe(2);

    metrics.addRenderTime(6);

    expect(metrics.getAverageRenderTimeMs()).toBeCloseTo(11 / 3);
  });

  it("ignores invalid render times", () => {
    const metrics = new DevUIMetrics();

    metrics.addRenderTime(Number.NaN);
    metrics.addRenderTime(-1);

    expect(metrics.getAverageRenderTimeMs()).toBe(0);
  });
});
