import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOBBY_CONFIG,
  LOBBY_CONFIG_FIELDS,
  LOBBY_CONFIG_KEYS,
  type LobbyConfig,
} from "@/server/src/content/lobbyConfig";
import { lobbyFormRows, stepLobbyConfig } from "./LobbyForm";

const at = (bound: "min" | "max"): LobbyConfig =>
  Object.fromEntries(
    LOBBY_CONFIG_KEYS.map((key) => [key, LOBBY_CONFIG_FIELDS[key][bound]]),
  ) as LobbyConfig;

describe("lobbyFormRows", () => {
  it("has one row per lobby setting, with its label and value", () => {
    expect(
      lobbyFormRows(DEFAULT_LOBBY_CONFIG).map(({ key, label, value }) => ({
        key,
        label,
        value,
      })),
    ).toEqual(
      LOBBY_CONFIG_KEYS.map((key) => ({
        key,
        label: LOBBY_CONFIG_FIELDS[key].label,
        value: DEFAULT_LOBBY_CONFIG[key],
      })),
    );
  });

  it("cannot go below the minimum nor above the maximum", () => {
    expect(lobbyFormRows(at("min")).map((row) => row.canDecrease)).toEqual(
      LOBBY_CONFIG_KEYS.map(() => false),
    );
    expect(lobbyFormRows(at("max")).map((row) => row.canIncrease)).toEqual(
      LOBBY_CONFIG_KEYS.map(() => false),
    );
  });
});

describe("stepLobbyConfig", () => {
  it.each(LOBBY_CONFIG_KEYS)("moves %s by its step, both ways", (key) => {
    const { min, max, step } = LOBBY_CONFIG_FIELDS[key];
    const low = { ...DEFAULT_LOBBY_CONFIG, [key]: min };

    const raised = stepLobbyConfig(low, key, 1);

    expect(raised).toEqual({ ...low, [key]: Math.min(max, min + step) });
    expect(stepLobbyConfig(raised, key, -1)).toEqual(low);
  });

  it.each(LOBBY_CONFIG_KEYS)("keeps %s within its bounds", (key) => {
    expect(stepLobbyConfig(at("min"), key, -1)).toEqual(at("min"));
    expect(stepLobbyConfig(at("max"), key, 1)).toEqual(at("max"));
  });
});
