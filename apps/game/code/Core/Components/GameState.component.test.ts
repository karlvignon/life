import { describe, expect, it } from "vitest";
import {
  DEFAULT_STAMINA_RECOVERY_PER_SECOND,
  GameStateComponent,
} from "./GameState.component";

describe("GameStateComponent", () => {
  it("provides the default stamina recovery rate", () => {
    expect(new GameStateComponent().staminaRecoveryPerSecond).toBe(
      DEFAULT_STAMINA_RECOVERY_PER_SECOND,
    );
  });

  it("accepts a custom stamina recovery rate", () => {
    expect(
      new GameStateComponent({ staminaRecoveryPerSecond: 2.5 })
        .staminaRecoveryPerSecond,
    ).toBe(2.5);
  });

  it("rejects invalid stamina recovery rates", () => {
    expect(
      () => new GameStateComponent({ staminaRecoveryPerSecond: -1 }),
    ).toThrow(RangeError);
    expect(
      () => new GameStateComponent({ staminaRecoveryPerSecond: Number.NaN }),
    ).toThrow(RangeError);
  });
});
