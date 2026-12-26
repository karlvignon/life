import { describe, expect, it } from "vitest";
import { advanceFold, foldAmount, PANEL_FOLD_MS } from "./PanelFold";

const FRAME_MS = PANEL_FOLD_MS / 10;

/** Avancement après `frames` frames de `dtMs`. */
function after(frames: number, dtMs: number, from: number, open: boolean) {
  let progress = from;
  for (let frame = 0; frame < frames; frame++) {
    progress = advanceFold(progress, open, dtMs);
  }
  return progress;
}

describe("advanceFold", () => {
  it("settles at once on the asked state when nothing is shown yet", () => {
    expect(advanceFold(Number.NaN, true, FRAME_MS)).toBe(1);
    expect(advanceFold(Number.NaN, false, 0)).toBe(0);
  });

  it("opens and closes in the same time, whatever the frame rate", () => {
    expect(after(1, PANEL_FOLD_MS, 0, true)).toBe(1);
    expect(after(1, PANEL_FOLD_MS, 1, false)).toBe(0);
    expect(after(5, FRAME_MS, 0, true)).toBeCloseTo(0.5);
    expect(after(10, FRAME_MS / 2, 0, true)).toBeCloseTo(0.5);
  });

  it("never goes past open or closed", () => {
    expect(after(3, PANEL_FOLD_MS, 0, true)).toBe(1);
    expect(after(3, PANEL_FOLD_MS, 1, false)).toBe(0);
  });

  it("turns back from where it is when asked the other way", () => {
    const halfway = after(5, FRAME_MS, 0, true);

    const back = advanceFold(halfway, false, FRAME_MS);

    expect(back).toBeCloseTo(halfway - FRAME_MS / PANEL_FOLD_MS);
  });

  it("stays put when no time passes", () => {
    expect(advanceFold(0.3, true, 0)).toBe(0.3);
    expect(advanceFold(0.3, false, Number.NaN)).toBe(0.3);
  });
});

describe("foldAmount", () => {
  it("goes from closed to open", () => {
    expect(foldAmount(0)).toBe(0);
    expect(foldAmount(0.5)).toBeCloseTo(0.5);
    expect(foldAmount(1)).toBe(1);
    expect(foldAmount(-1)).toBe(0);
    expect(foldAmount(2)).toBe(1);
  });

  it("only ever unfolds more as it advances", () => {
    let previous = 0;
    for (let step = 1; step <= 20; step++) {
      const amount = foldAmount(step / 20);
      expect(amount).toBeGreaterThan(previous);
      previous = amount;
    }
  });

  it("starts and ends gently: slower at both ends than in the middle", () => {
    const start = foldAmount(0.1) - foldAmount(0);
    const middle = foldAmount(0.55) - foldAmount(0.45);
    const end = foldAmount(1) - foldAmount(0.9);

    expect(start).toBeLessThan(middle);
    expect(end).toBeLessThan(middle);
  });
});
