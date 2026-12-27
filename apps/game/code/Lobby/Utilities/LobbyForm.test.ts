import { describe, expect, it } from "vitest";
import {
  boundLobbyConfig,
  DEFAULT_LOBBY_CONFIG,
  gridKindChoiceOf,
  LOBBY_CONFIG_FIELDS,
  LOBBY_CONFIG_KEYS,
  presetChoiceOf,
  resolveLobbyConfig,
  seatCount,
  type LobbyConfig,
  type LobbyConfigField,
} from "@/shared/content/lobbyConfig";
import { LOBBY_PRESETS } from "@/shared/content/lobbyPresets/lobbyPresets";
import type { GridKind } from "@/shared/content/map/grid";
import { GRID_KIND_LABELS, GRID_KINDS } from "@/shared/content/map/mapGrid";
import { RACE_PRESET } from "@/shared/content/lobbyPresets/race.preset";
import {
  CUSTOM_LOBBY_LABEL,
  lobbyFormRows,
  lobbyFormTabs,
  lobbyPresetSummary,
  selectLobbyPreset,
  stepLobbyConfig,
  type LobbySettingKey,
} from "./LobbyForm";

/** Les réglages de l'onglet « Custom » : tous, sauf le choix du preset. */
const SETTING_KEYS = LOBBY_CONFIG_KEYS.filter(
  (key): key is LobbySettingKey => key !== "preset",
);
const RACE = presetChoiceOf(RACE_PRESET);

/** Chaque réglage à cette borne, sans preset. */
const at = (bound: "min" | "max"): LobbyConfig => ({
  ...(Object.fromEntries(
    LOBBY_CONFIG_KEYS.map((key) => [key, LOBBY_CONFIG_FIELDS[key][bound]]),
  ) as LobbyConfig),
  preset: 0,
});

describe("lobbyFormTabs", () => {
  it("has a Custom tab first, then one per preset", () => {
    expect(lobbyFormTabs(DEFAULT_LOBBY_CONFIG)).toEqual([
      { preset: 0, label: CUSTOM_LOBBY_LABEL, active: true },
      ...LOBBY_PRESETS.map((preset) => ({
        preset: presetChoiceOf(preset),
        label: preset.label,
        active: false,
      })),
    ]);
    expect(CUSTOM_LOBBY_LABEL).toBe("Custom");
    expect(
      lobbyFormTabs(DEFAULT_LOBBY_CONFIG).map(({ label }) => label),
    ).toContain("Race");
  });

  it("opens the tab of the chosen preset, and only that one", () => {
    const tabs = lobbyFormTabs(selectLobbyPreset(DEFAULT_LOBBY_CONFIG, RACE));

    expect(tabs.filter(({ active }) => active)).toEqual([
      { preset: RACE, label: RACE_PRESET.label, active: true },
    ]);
  });
});

describe("lobbyFormRows", () => {
  it("has one row per lobby setting on the Custom tab, with its label and value", () => {
    expect(
      lobbyFormRows(DEFAULT_LOBBY_CONFIG).map(({ key, label, value }) => ({
        key,
        label,
        value,
      })),
    ).toEqual(
      SETTING_KEYS.map((key) => ({
        key,
        label: LOBBY_CONFIG_FIELDS[key].label,
        value: DEFAULT_LOBBY_CONFIG[key],
      })),
    );
  });

  it("shows a number as it is, and a choice by its name", () => {
    for (const config of [DEFAULT_LOBBY_CONFIG, at("min"), at("max")]) {
      for (const row of lobbyFormRows(config)) {
        const field: LobbyConfigField = LOBBY_CONFIG_FIELDS[row.key];
        const { choices, min } = field;
        expect(row.text).toBe(
          choices ? choices[row.value - min] : String(row.value),
        );
      }
    }
    // Le type de cases se choisit par son nom, pas par son rang.
    const cells = (kind: GridKind) =>
      lobbyFormRows({
        ...DEFAULT_LOBBY_CONFIG,
        gridKind: gridKindChoiceOf(kind),
      }).find(({ key }) => key === "gridKind")!.text;
    expect(GRID_KINDS.map(cells)).toEqual(
      GRID_KINDS.map((kind) => GRID_KIND_LABELS[kind]),
    );
  });

  it("cannot go below the minimum nor above the maximum", () => {
    expect(lobbyFormRows(at("min")).map((row) => row.canDecrease)).toEqual(
      SETTING_KEYS.map(() => false),
    );
    expect(lobbyFormRows(at("max")).map((row) => row.canIncrease)).toEqual(
      SETTING_KEYS.map(() => false),
    );
  });

  it("has no option on the tab of a preset", () => {
    for (const preset of LOBBY_PRESETS) {
      expect(
        lobbyFormRows(
          selectLobbyPreset(DEFAULT_LOBBY_CONFIG, presetChoiceOf(preset)),
        ),
      ).toEqual([]);
    }
  });
});

describe("lobbyPresetSummary", () => {
  it("says nothing on the Custom tab", () => {
    expect(lobbyPresetSummary(DEFAULT_LOBBY_CONFIG)).toBeNull();
  });

  it("says in one line the lobby a preset creates", () => {
    const lobby = resolveLobbyConfig({ preset: RACE });

    const summary = lobbyPresetSummary(selectLobbyPreset(at("max"), RACE))!;

    expect(summary).toContain(`${lobby.gridWidth} × ${lobby.gridHeight}`);
    expect(summary).toContain(`${seatCount(lobby)} players`);
    expect(summary).toContain(`${lobby.sacredTreeCount} sacred tree`);
  });
});

describe("selectLobbyPreset", () => {
  it("changes tab without touching the Custom settings, found again on the way back", () => {
    const custom = stepLobbyConfig(DEFAULT_LOBBY_CONFIG, "gridWidth", -1);

    const race = selectLobbyPreset(custom, RACE);

    expect(race).toEqual({ ...custom, preset: RACE });
    expect(selectLobbyPreset(race, 0)).toEqual(custom);
    // Le lobby créé, lui, est celui du preset.
    expect(resolveLobbyConfig(race)).toEqual(
      resolveLobbyConfig({ preset: RACE }),
    );
  });

  it("stays on a tab that exists", () => {
    expect(selectLobbyPreset(DEFAULT_LOBBY_CONFIG, 99).preset).toBe(
      LOBBY_PRESETS.length,
    );
    expect(selectLobbyPreset(DEFAULT_LOBBY_CONFIG, -1).preset).toBe(0);
  });
});

describe("stepLobbyConfig", () => {
  it.each(SETTING_KEYS)("moves %s by its step, both ways", (key) => {
    const { min, max, step } = LOBBY_CONFIG_FIELDS[key];
    const low = { ...DEFAULT_LOBBY_CONFIG, [key]: min };

    const raised = stepLobbyConfig(low, key, 1);

    expect(raised).toEqual({ ...low, [key]: Math.min(max, min + step) });
    expect(stepLobbyConfig(raised, key, -1)).toEqual(low);
  });

  it.each(SETTING_KEYS)("keeps %s within its bounds", (key) => {
    expect(stepLobbyConfig(at("min"), key, -1)).toEqual(at("min"));
    expect(stepLobbyConfig(at("max"), key, 1)).toEqual(at("max"));
  });

  it("gives a configuration as the form sends it", () => {
    const stepped = stepLobbyConfig(DEFAULT_LOBBY_CONFIG, "teamCount", 1);

    expect(boundLobbyConfig(stepped)).toEqual(stepped);
  });
});
