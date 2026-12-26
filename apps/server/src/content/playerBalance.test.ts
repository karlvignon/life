import { describe, expect, it } from "vitest";
import {
  createPlayerBalance,
  DEFAULT_STAMINA_RECOVERY_PER_CYCLE,
} from "./playerBalance";

describe("createPlayerBalance", () => {
  it("provides the default stamina recovery per cycle", () => {
    expect(createPlayerBalance().staminaRecoveryPerCycle).toBe(
      DEFAULT_STAMINA_RECOVERY_PER_CYCLE,
    );
  });

  it("accepts a custom stamina recovery per cycle", () => {
    expect(
      createPlayerBalance({ staminaRecoveryPerCycle: 2.5 })
        .staminaRecoveryPerCycle,
    ).toBe(2.5);
  });

  it("rejects invalid stamina recovery per cycles", () => {
    expect(() => createPlayerBalance({ staminaRecoveryPerCycle: -1 })).toThrow(
      RangeError,
    );
    expect(() =>
      createPlayerBalance({ staminaRecoveryPerCycle: Number.NaN }),
    ).toThrow(RangeError);
  });
});
