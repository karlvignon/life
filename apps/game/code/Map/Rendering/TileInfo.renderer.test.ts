import { describe, expect, it } from "vitest";
import { formatModifier } from "./TileInfo.renderer";

describe("TileInfoRenderer modifier formatting", () => {
  const source = { sourceName: "Static", sourceX: 2, sourceY: 3 };

  it("formats an absolute temperature decrease with its author", () => {
    expect(
      formatModifier({
        ...source,
        property: "degrees",
        mode: "absolute",
        value: -2,
      }),
    ).toBe("Temperature -2°C ABS · Static (2,3)");
  });

  it("formats a proportional wind increase as a percentage", () => {
    expect(
      formatModifier({
        ...source,
        property: "windStrength",
        mode: "proportional",
        value: 0.125,
      }),
    ).toBe("Wind +12.5% PROP · Static (2,3)");
  });
});
