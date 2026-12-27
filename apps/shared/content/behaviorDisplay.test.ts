import { describe, expect, it } from "vitest";
import {
  BEHAVIOR_ICON_IDS,
  isBehaviorIconId,
  validateBehaviorDisplay,
  type BehaviorDisplay,
} from "./behaviorDisplay";
import { validateBehaviorDefinition } from "./behaviors";
import { cardPowersOf } from "./cards/CardPower";
import { GRID_KINDS } from "./map/mapGrid";

const display = (overrides: Record<string, unknown> = {}): BehaviorDisplay => ({
  icon: BEHAVIOR_ICON_IDS[0],
  color: 0x123456,
  ...overrides,
});

describe("behavior display", () => {
  it("recognises the icons of the content, and no other name", () => {
    expect(BEHAVIOR_ICON_IDS.every(isBehaviorIconId)).toBe(true);
    expect(isBehaviorIconId("toString")).toBe(false);
    expect(isBehaviorIconId(undefined)).toBe(false);
  });

  it("refuses an unknown icon and a color that is not one", () => {
    expect(() => validateBehaviorDisplay(display())).not.toThrow();
    expect(() => validateBehaviorDisplay(display({ icon: "missing" }))).toThrow(
      RangeError,
    );
    for (const color of [-1, 0x1000000, 0.5, Number.NaN]) {
      expect(() => validateBehaviorDisplay(display({ color }))).toThrow(
        RangeError,
      );
    }
  });

  it("is checked with the behavior that declares it, and stays optional", () => {
    const marker = {
      id: "marker",
      kind: "cell.passive",
      inheritableScore: 0,
    } as const;
    expect(() => validateBehaviorDefinition(marker)).not.toThrow();
    expect(() =>
      validateBehaviorDefinition({
        ...marker,
        display: display({ icon: "missing" }),
      }),
    ).toThrow(RangeError);
  });

  it.each(GRID_KINDS)(
    "tells the powers apart by icon and by color on a %s grid",
    (gridKind) => {
      const displays = cardPowersOf(gridKind).map(
        ({ behavior }) => behavior.display,
      );
      displays.forEach((shown) => validateBehaviorDisplay(shown));
      expect(new Set(displays.map(({ icon }) => icon)).size).toBe(
        displays.length,
      );
      expect(new Set(displays.map(({ color }) => color)).size).toBe(
        displays.length,
      );
    },
  );
});
