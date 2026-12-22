import { describe, expect, it } from "vitest";
import {
  createPlayerBalance,
  DEFAULT_STAMINA_RECOVERY_PER_SECOND,
} from "./PlayerBalance";

describe("createPlayerBalance", () => {
  it("provides the default stamina recovery rate", () => {
    expect(createPlayerBalance().staminaRecoveryPerSecond).toBe(
      DEFAULT_STAMINA_RECOVERY_PER_SECOND,
    );
  });

  it("accepts a custom stamina recovery rate", () => {
    expect(
      createPlayerBalance({ staminaRecoveryPerSecond: 2.5 })
        .staminaRecoveryPerSecond,
    ).toBe(2.5);
  });

  it("rejects invalid stamina recovery rates", () => {
    expect(() => createPlayerBalance({ staminaRecoveryPerSecond: -1 })).toThrow(
      RangeError,
    );
    expect(() =>
      createPlayerBalance({ staminaRecoveryPerSecond: Number.NaN }),
    ).toThrow(RangeError);
  });
});
