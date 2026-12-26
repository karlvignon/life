import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOBBY_CONFIG,
  LOBBY_CONFIG_FIELDS,
  matchSettingsOf,
} from "../../content/lobbyConfig";
import { createLobbyPolicy } from "./LobbyPolicy";

/** Une demande valide qui diffère du défaut sur chaque réglage. */
const REQUESTED = Object.fromEntries(
  Object.entries(LOBBY_CONFIG_FIELDS).map(([key, field]) => [
    key,
    field.default === field.min ? field.max : field.min,
  ]),
);

describe("LobbyPolicy", () => {
  it("grants the requested configuration on a dev server", () => {
    const policy = createLobbyPolicy({ dev: true });

    expect(policy.resolve(REQUESTED)).toEqual(REQUESTED);
    expect(policy.devCommands).toBe(true);
  });

  it("still bounds what a dev client asks for", () => {
    const policy = createLobbyPolicy({ dev: true });

    expect(policy.resolve({ teamCount: 1e9 }).teamCount).toBe(
      LOBBY_CONFIG_FIELDS.teamCount.max,
    );
    expect(policy.resolve("garbage")).toEqual(DEFAULT_LOBBY_CONFIG);
  });

  it("hosts the game its lobby describes", () => {
    const policy = createLobbyPolicy({ dev: false });

    expect(policy.matchConfigFor(DEFAULT_LOBBY_CONFIG)).toMatchObject(
      matchSettingsOf(DEFAULT_LOBBY_CONFIG),
    );
  });

  it("imposes the default configuration otherwise", () => {
    const policy = createLobbyPolicy({ dev: false });

    expect(policy.resolve(REQUESTED)).toEqual(DEFAULT_LOBBY_CONFIG);
    expect(policy.devCommands).toBe(false);
  });
});
