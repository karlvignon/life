import { describe, expect, it } from "vitest";
import { formatModifier, formatOwnership } from "./TileInfo.renderer";

describe("TileInfoRenderer ownership formatting", () => {
  it("names the owner of a cell", () => {
    expect(
      formatOwnership({ playerId: "player-1", capture: null, runner: null }),
    ).toBe("OWNER  player-1");
  });

  it("says a cell nobody holds is neutral", () => {
    expect(
      formatOwnership({ playerId: null, capture: null, runner: null }),
    ).toBe("OWNER  Neutral");
  });

  it("adds the capture of a cell that can be captured", () => {
    expect(
      formatOwnership({
        playerId: null,
        capture: { cycles: 0, required: 10, playerId: null },
        runner: null,
      }),
    ).toBe("OWNER  Neutral\nCAPTURE  0/10");
    expect(
      formatOwnership({
        playerId: "player-1",
        capture: { cycles: 3, required: 10, playerId: "player-2" },
        runner: null,
      }),
    ).toBe("OWNER  player-1\nCAPTURE  3/10 · player-2");
  });
});

describe("TileInfoRenderer run formatting", () => {
  it("shows how long the head of a run has waited, then that it is ready", () => {
    const cell = { playerId: "player-1", capture: null };
    expect(
      formatOwnership({ ...cell, runner: { waited: 1, required: 3 } }),
    ).toBe("OWNER  player-1\nRUN  1/3");
    expect(
      formatOwnership({ ...cell, runner: { waited: 3, required: 3 } }),
    ).toBe("OWNER  player-1\nRUN  ready");
  });
});

describe("TileInfoRenderer modifier formatting", () => {
  // Modificateur inné : ni nom, ni échéance.
  const source = {
    name: null,
    sourceName: "Static",
    sourceX: 2,
    sourceY: 3,
    remainingCycles: null,
  };

  it("formats an absolute temperature decrease with its author", () => {
    expect(
      formatModifier({
        ...source,
        attribute: "degrees",
        operation: "add",
        value: -2,
      }),
    ).toBe("Temperature -2°C ABS · Static (2,3)");
  });

  it("formats a proportional wind increase as a percentage", () => {
    expect(
      formatModifier({
        ...source,
        attribute: "windStrength",
        operation: "percent",
        value: 0.125,
      }),
    ).toBe("Wind +12.5% PROP · Static (2,3)");
  });

  it("formats the modifiers a cell carries: no unit, same layout", () => {
    expect(
      formatModifier({
        ...source,
        attribute: "damageResistance",
        operation: "add",
        value: 1,
      }),
    ).toBe("Damage resistance +100% ABS · Static (2,3)");
    expect(
      formatModifier({
        ...source,
        attribute: "seedRange",
        operation: "add",
        value: 3,
      }),
    ).toBe("Seed range +3 ABS · Static (2,3)");
    expect(
      formatModifier({
        ...source,
        attribute: "maximumLife",
        operation: "add",
        value: -20,
      }),
    ).toBe("Max life -20 ABS · Static (2,3)");
  });

  it("names a modifier placed by an effect and tells how long it lasts", () => {
    const placed = {
      ...source,
      name: "tree-shade",
      attribute: "degrees" as const,
      operation: "add" as const,
      value: -2,
    };
    expect(formatModifier(placed)).toBe(
      "Temperature -2°C ABS · Static (2,3) · tree-shade",
    );
    expect(formatModifier({ ...placed, remainingCycles: 3 })).toBe(
      "Temperature -2°C ABS · Static (2,3) · tree-shade · 3 cycles left",
    );
    expect(formatModifier({ ...placed, remainingCycles: 1 })).toBe(
      "Temperature -2°C ABS · Static (2,3) · tree-shade · 1 cycle left",
    );
  });
});
