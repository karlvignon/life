import { describe, expect, it } from "vitest";
import {
  DEFAULT_STAMINA_RECOVERY_PER_SECOND,
  GameBalance,
} from "./GameBalance.resource";

describe("GameBalance", () => {
  it("provides the default stamina recovery rate", () => {
    expect(new GameBalance().staminaRecoveryPerSecond).toBe(
      DEFAULT_STAMINA_RECOVERY_PER_SECOND,
    );
  });

  it("accepts a custom stamina recovery rate", () => {
    expect(
      new GameBalance({ staminaRecoveryPerSecond: 2.5 })
        .staminaRecoveryPerSecond,
    ).toBe(2.5);
  });

  it("rejects invalid stamina recovery rates", () => {
    expect(() => new GameBalance({ staminaRecoveryPerSecond: -1 })).toThrow(
      RangeError,
    );
    expect(
      () => new GameBalance({ staminaRecoveryPerSecond: Number.NaN }),
    ).toThrow(RangeError);
  });
});
