import { describe, expect, it } from "vitest";
import { formatModifier } from "./TileInfo.renderer";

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
