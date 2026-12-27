import { describe, expect, it } from "vitest";
import { DEFAULT_MAXIMUM_STAMINA } from "@/shared/content/playerBalance";
import { BLUE_TEAM_ID } from "@/shared/content/roster";
import { createTestEngine } from "../Testing/fixtures";
import { createPlayer, type PlayerSeed } from "./player";

const player = (seed: Partial<PlayerSeed> = {}, id = "a") =>
  createPlayer(id, { teamId: BLUE_TEAM_ID, ...seed }, []);

describe("createPlayer", () => {
  it("starts full by default and clamps the initial value to the maximum", () => {
    expect(player()).toMatchObject({
      stamina: DEFAULT_MAXIMUM_STAMINA,
      maximumStamina: DEFAULT_MAXIMUM_STAMINA,
    });
    expect(player({ maximumStamina: 20, initialStamina: 50 })).toMatchObject({
      stamina: 20,
      maximumStamina: 20,
    });
  });

  it("rejects invalid stamina configuration", () => {
    expect(() => player({ maximumStamina: 0 })).toThrow(RangeError);
    expect(() => player({ maximumStamina: Number.NaN })).toThrow(RangeError);
    expect(() => player({ initialStamina: -1 })).toThrow(RangeError);
  });

  it.each<[string, () => unknown, string]>([
    [
      "an empty player id",
      () => player({}, " "),
      "player id must not be empty",
    ],
    [
      "an empty player label",
      () => player({ label: " " }),
      "player label must not be empty",
    ],
  ])("rejects %s", (_label, create, message) => {
    expect(create).toThrow(message);
  });

  it("rejects an unknown team", () => {
    // Le moteur dit « Unknown team: green », l'ancien « Unknown team id: green ».
    const engine = createTestEngine();
    expect(() => engine.addPlayer("a", { teamId: "green" })).toThrow(
      RangeError,
    );
    expect(engine.state.players.has("a")).toBe(false);
  });
});
