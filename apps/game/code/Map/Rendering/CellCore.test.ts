import { describe, expect, it } from "vitest";
import { coreInset } from "./CellCore";

describe("coreInset", () => {
  it("leaves a team coloured ring around a visible core", () => {
    for (let size = 3; size <= 64; size++) {
      const inset = coreInset(size);
      expect(inset).toBeGreaterThanOrEqual(1);
      expect(size - inset! * 2).toBeGreaterThanOrEqual(1);
      expect(size - inset! * 2).toBeLessThan(size);
    }
  });

  it("draws no core in a cell too small to hold one", () => {
    expect(coreInset(1)).toBeNull();
    expect(coreInset(2)).toBeNull();
  });
});
