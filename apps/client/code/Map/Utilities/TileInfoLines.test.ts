import { describe, expect, it } from "vitest";
import { contentMessage, literal } from "../../Core/I18n/Message";
import { translate } from "../../Core/I18n/translate";
import { modifierParts, ownershipLines } from "./TileInfoLines";

// Les phrases se lisent traduites, comme le joueur les lit : une ligne par
// information de possession, un modificateur sur une ligne.
const formatOwnership = (cell: Parameters<typeof ownershipLines>[0]) =>
  ownershipLines(cell).map(translate).join("\n");
const formatModifier = (modifier: Parameters<typeof modifierParts>[0]) =>
  modifierParts(modifier).map(translate).join(" · ");

describe("ownershipLines", () => {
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

describe("ownershipLines of the head of a run", () => {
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

describe("modifierParts", () => {
  // Modificateur inné : ni nom, ni échéance.
  const source = {
    name: null,
    sourceName: contentMessage("essences.static.name", "Static"),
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

  it("shows the identifier of an author the catalog does not know", () => {
    expect(
      formatModifier({
        ...source,
        sourceName: literal("essence-7"),
        attribute: "guard",
        operation: "add",
        value: 0.25,
      }),
    ).toBe("Guard +25% ABS · essence-7 (2,3)");
  });

  it("counts a silence as it is, with no unit", () => {
    expect(
      formatModifier({
        ...source,
        name: contentMessage("modifiers.silencer.name", "silencer"),
        attribute: "silence",
        operation: "add",
        value: 1,
      }),
    ).toBe("Silence +1 ABS · Static (2,3) · silencer");
  });

  it("names a modifier placed by an effect and tells how long it lasts", () => {
    const placed = {
      ...source,
      name: contentMessage("modifiers.tree-shade.name", "tree-shade"),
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
