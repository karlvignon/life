import { describe, expect, it } from "vitest";
import {
  BLUE_TEAM_ID,
  createRoster,
  createTeamCatalog,
  RED_TEAM_ID,
} from "@/server/src/content/roster";
import {
  DEFEAT_TITLE,
  presentMatchBanner,
  presentScoreboard,
  teamScores,
  VICTORY_TITLE,
} from "./MatchScore";

const teams = createTeamCatalog(createRoster().teams);
const blue = teams.get(BLUE_TEAM_ID)!;
const red = teams.get(RED_TEAM_ID)!;

describe("teamScores", () => {
  it("adds up the points of the players of each team", () => {
    const lines = teamScores(teams.values(), [
      { teamId: BLUE_TEAM_ID, points: 1 },
      { teamId: RED_TEAM_ID, points: 2 },
      { teamId: BLUE_TEAM_ID, points: 3 },
    ]);

    expect(lines).toEqual([
      { teamId: blue.id, label: blue.label, color: blue.color, points: 4 },
      { teamId: red.id, label: red.label, color: red.color, points: 2 },
    ]);
  });

  it("lists a team that has no point yet", () => {
    expect(teamScores(teams.values(), []).map(({ points }) => points)).toEqual([
      0, 0,
    ]);
  });
});

describe("presentScoreboard", () => {
  it("shows nothing for a match without an objective", () => {
    expect(presentScoreboard([], null)).toBeNull();
    expect(presentScoreboard([], 2)).toEqual({ lines: [], goal: 2 });
  });
});

describe("presentMatchBanner", () => {
  it("says nothing while the match is played", () => {
    expect(presentMatchBanner(undefined, BLUE_TEAM_ID)).toBeNull();
  });

  it("tells the winning team from the others", () => {
    expect(presentMatchBanner(blue, BLUE_TEAM_ID)).toMatchObject({
      title: VICTORY_TITLE,
      color: blue.color,
    });
    expect(presentMatchBanner(blue, RED_TEAM_ID)).toMatchObject({
      title: DEFEAT_TITLE,
      color: blue.color,
    });
  });
});
