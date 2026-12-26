import { describe, expect, it } from "vitest";
import { createRoster, DEFAULT_ROSTER_SHAPE } from "./roster";

describe("createRoster", () => {
  it("builds two teams of two by default, seat by seat", () => {
    const { teams, players } = createRoster();

    expect(teams).toHaveLength(DEFAULT_ROSTER_SHAPE.teamCount);
    expect(players.map(({ id, teamId }) => [id, teamId])).toEqual([
      ["player-1", teams[0].id],
      ["player-2", teams[0].id],
      ["player-3", teams[1].id],
      ["player-4", teams[1].id],
    ]);
  });

  it.each([
    { teamCount: 1, playersPerTeam: 1 },
    { teamCount: 3, playersPerTeam: 1 },
    { teamCount: 2, playersPerTeam: 4 },
    { teamCount: 12, playersPerTeam: 3 },
  ])("scales to $teamCount team(s) of $playersPerTeam", (shape) => {
    const { teams, players } = createRoster(shape);

    expect(teams).toHaveLength(shape.teamCount);
    expect(players).toHaveLength(shape.teamCount * shape.playersPerTeam);
    for (const team of teams) {
      expect(players.filter(({ teamId }) => teamId === team.id)).toHaveLength(
        shape.playersPerTeam,
      );
    }
    // Chaque équipe et chaque joueur se distinguent des autres.
    expect(new Set(teams.map(({ id }) => id)).size).toBe(teams.length);
    expect(new Set(teams.map(({ color }) => color)).size).toBe(teams.length);
    expect(new Set(players.map(({ id }) => id)).size).toBe(players.length);
  });

  it("gives the same roster to every world built from the same shape", () => {
    const shape = { teamCount: 5, playersPerTeam: 2 };

    expect(createRoster(shape)).toEqual(createRoster(shape));
  });

  it("lets the primary player override the first seat only", () => {
    const { players } = createRoster(undefined, {
      label: "Ada",
      maximumStamina: 50,
    });

    expect(players[0]).toMatchObject({
      id: "player-1",
      label: "Ada",
      maximumStamina: 50,
    });
    expect(players[1]).toMatchObject({ id: "player-2", label: "Player 2" });
  });

  it.each([
    { teamCount: 0, playersPerTeam: 2 },
    { teamCount: 2, playersPerTeam: 0 },
    { teamCount: 1.5, playersPerTeam: 2 },
  ])("rejects the shape $teamCount × $playersPerTeam", (shape) => {
    expect(() => createRoster(shape)).toThrow(RangeError);
  });
});
