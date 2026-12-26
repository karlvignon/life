import { describe, expect, it } from "vitest";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  applyObjectives,
  installObjectivesState,
  ObjectivesResource,
  type ObjectivesConfig,
} from "./main";

function setup(config?: ObjectivesConfig) {
  const runtime = new GameRuntime();
  installObjectivesState(runtime, config);
  const { world } = runtime;
  return { world, objectives: world.resources.get(ObjectivesResource) };
}

describe("objectives on the client", () => {
  it("starts with the goal of the match, no point and no winner", () => {
    const { objectives } = setup({ victory: { sacredTrees: 2 } });

    expect(objectives.sacredTreesToWin).toBe(2);
    expect([...objectives.points]).toEqual([]);
    expect(objectives.winnerTeamId).toBeNull();
  });

  it("has no goal in a match that never ends", () => {
    expect(setup().objectives.sacredTreesToWin).toBeNull();
  });

  it("follows the points and the winner the server sends", () => {
    const { world, objectives } = setup({ victory: { sacredTrees: 2 } });

    applyObjectives(world, {
      points: [
        { playerId: "ada", points: 1 },
        { playerId: "bob", points: 0 },
      ],
      winnerTeamId: null,
    });
    // Un joueur sans point n'est pas dans la table, comme chez le moteur.
    expect([...objectives.points]).toEqual([["ada", 1]]);
    expect(objectives.winnerTeamId).toBeNull();

    // L'arbre change de main : le point passe d'un joueur à l'autre.
    applyObjectives(world, {
      points: [
        { playerId: "ada", points: 0 },
        { playerId: "bob", points: 2 },
      ],
      winnerTeamId: "red",
    });
    expect([...objectives.points]).toEqual([["bob", 2]]);
    expect(objectives.winnerTeamId).toBe("red");
  });

  it("forgets the points of a player the server no longer lists", () => {
    const { world, objectives } = setup();
    applyObjectives(world, {
      points: [{ playerId: "ada", points: 1 }],
      winnerTeamId: null,
    });

    applyObjectives(world, { points: [], winnerTeamId: null });

    expect(objectives.points.size).toBe(0);
  });
});
