import { describe, expect, it } from "vitest";
import {
  BLUE_PLAYER,
  createTestEngine,
  rejectionOf,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { Command } from "../types";

type SetCardRules = Extract<Command, { type: "setCardRules" }>;

function setRules(rules: Partial<SetCardRules> = {}): SetCardRules {
  return {
    type: "setCardRules",
    playerId: BLUE_PLAYER,
    commandId: "c1",
    ...rules,
  };
}

describe("setCardRules", () => {
  it("coupe puis rétablit les coûts en stamina", () => {
    const engine = createTestEngine();
    expect(engine.state.cards.rules.staminaCostsDisabled).toBe(false);

    stepWithoutCycle(engine, [setRules({ staminaCostsDisabled: true })]);
    expect(engine.state.cards.rules.staminaCostsDisabled).toBe(true);

    stepWithoutCycle(engine, [setRules({ staminaCostsDisabled: false })]);
    expect(engine.state.cards.rules.staminaCostsDisabled).toBe(false);
  });

  it("garde la valeur d'une règle que la commande ne cite pas", () => {
    const engine = createTestEngine({
      cardRules: { staminaCostsDisabled: true },
    });

    const result = stepWithoutCycle(engine, [setRules()]);

    expect(result.rejections).toEqual([]);
    expect(engine.state.cards.rules.staminaCostsDisabled).toBe(true);
  });

  it("refuse PLAYER_NOT_FOUND sans modifier l'état", () => {
    const engine = createTestEngine();
    expect(
      rejectionOf(
        engine,
        setRules({ playerId: "ghost", staminaCostsDisabled: true }),
      ),
    ).toBe("PLAYER_NOT_FOUND");
  });
});
