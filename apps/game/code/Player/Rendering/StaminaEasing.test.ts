import { describe, expect, it } from "vitest";
import { easeStamina, STAMINA_EASING_MS } from "./StaminaEasing";

const MAXIMUM = 100;
const FRAME_MS = STAMINA_EASING_MS / 10;

/** Valeur affichée après `frames` frames de `dtMs`. */
function after(frames: number, dtMs: number, from: number, to: number) {
  let displayed = from;
  for (let frame = 0; frame < frames; frame++) {
    displayed = easeStamina(displayed, to, MAXIMUM, dtMs);
  }
  return displayed;
}

describe("easeStamina", () => {
  it("shows the real value at once when nothing is displayed yet", () => {
    expect(easeStamina(Number.NaN, 40, MAXIMUM, FRAME_MS)).toBe(40);
    expect(easeStamina(Number.NaN, 40, MAXIMUM, 0)).toBe(40);
  });

  it.each([
    ["up", 20, 60],
    ["down", 60, 20],
  ])("glides %s towards the real value without passing it", (_, from, to) => {
    let displayed = from;
    for (let frame = 0; frame < 5; frame++) {
      const next = easeStamina(displayed, to, MAXIMUM, FRAME_MS);
      expect(Math.abs(to - next)).toBeLessThan(Math.abs(to - displayed));
      expect(Math.sign(to - next)).toBe(Math.sign(to - from));
      displayed = next;
    }
  });

  it("covers the same distance whatever the frame rate", () => {
    const oneFrame = after(1, STAMINA_EASING_MS, 0, 50);

    expect(after(10, STAMINA_EASING_MS / 10, 0, 50)).toBeCloseTo(oneFrame);
    expect(oneFrame).toBeCloseTo(50 * (1 - 1 / Math.E));
  });

  it("settles on the real value once close enough", () => {
    expect(after(100, STAMINA_EASING_MS, 0, 50)).toBe(50);
    expect(easeStamina(50 - MAXIMUM / 10_000, 50, MAXIMUM, 0)).toBe(50);
  });

  it("stays put when no time passes or the value is reached", () => {
    expect(easeStamina(20, 60, MAXIMUM, 0)).toBe(20);
    expect(easeStamina(60, 60, MAXIMUM, FRAME_MS)).toBe(60);
  });
});
