import { describe, expect, it } from "vitest";
import { formatReproductibilityScore } from "./ReproductibilityScore";

describe("formatReproductibilityScore", () => {
  it("writes an integer score as it is", () => {
    expect(formatReproductibilityScore(10)).toBe("10");
    expect(formatReproductibilityScore(0)).toBe("0");
  });

  it("keeps at most two decimals, rounded", () => {
    expect(formatReproductibilityScore(8.125)).toBe("8.13");
    expect(formatReproductibilityScore(3.14159)).toBe("3.14");
  });

  it("drops trailing zeros", () => {
    expect(formatReproductibilityScore(-1.5)).toBe("-1.5");
    expect(formatReproductibilityScore(2.001)).toBe("2");
  });
});
