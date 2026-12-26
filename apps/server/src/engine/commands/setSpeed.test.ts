import { describe, expect, it } from "vitest";
import {
  BLUE_PLAYER,
  createTestEngine,
  rejectionOf,
  stepOnce,
} from "../Testing/fixtures";
import type { Command } from "../types";

function setSpeed(stepsPerSecond: number): Command {
  return {
    type: "setSpeed",
    playerId: BLUE_PLAYER,
    commandId: "c1",
    stepsPerSecond,
  };
}

describe("setSpeed", () => {
  it("ramène la vitesse demandée dans les bornes de la partie", () => {
    const engine = createTestEngine({
      simulation: { minSpeed: 2, maxSpeed: 10, initialSpeed: 5 },
    });
    const { minimum, maximum } = engine.state.rules.speed;

    stepOnce(engine, [setSpeed(maximum + 100)]);
    expect(engine.state.clock.stepsPerSecond).toBe(maximum);

    stepOnce(engine, [setSpeed(0)]);
    expect(engine.state.clock.stepsPerSecond).toBe(minimum);
  });

  it("met la simulation en pause à partir du pas suivant", () => {
    const engine = createTestEngine();

    // Le pas de la commande ouvre encore son cycle : l'horloge passe avant.
    stepOnce(engine, [setSpeed(0)]);
    expect(engine.state.clock.cycle).toBe(1);

    stepOnce(engine);
    stepOnce(engine);
    expect(engine.state.clock.cycle).toBe(1);
  });

  it("refuse PLAYER_NOT_FOUND sans modifier l'état", () => {
    const engine = createTestEngine();
    expect(rejectionOf(engine, { ...setSpeed(1), playerId: "ghost" })).toBe(
      "PLAYER_NOT_FOUND",
    );
  });
});
