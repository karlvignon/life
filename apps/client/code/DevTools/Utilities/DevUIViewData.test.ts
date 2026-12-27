import { describe, expect, it } from "vitest";
import { createDevSettings } from "../../Core/Contracts/DevSettings.contract";
import {
  MAX_OVERRIDE_DEGREES,
  MAX_OVERRIDE_WIND_STRENGTH,
  MIN_OVERRIDE_DEGREES,
  MIN_OVERRIDE_WIND_STRENGTH,
} from "../Types/DevUI.type";
import {
  denormalize,
  editableWeatherOverride,
  presentDevUI,
  type DevUISources,
} from "./DevUIViewData";

const WIND_SPAN = MAX_OVERRIDE_WIND_STRENGTH - MIN_OVERRIDE_WIND_STRENGTH;
const DEGREES_SPAN = MAX_OVERRIDE_DEGREES - MIN_OVERRIDE_DEGREES;

function sources(overrides: Partial<DevUISources> = {}): DevUISources {
  return {
    open: true,
    behaviorsOpen: true,
    behaviorCapacity: 1,
    behaviors: [],
    fps: 60,
    averageRenderTimeMs: 1.5,
    speed: { stepsPerSecond: 1, minimum: 0, maximum: 10 },
    weather: { windStrength: 12.5, degrees: 21 },
    weatherOverride: null,
    cardStaminaCostsDisabled: false,
    settings: createDevSettings(),
    ...overrides,
  };
}

describe("presentDevUI", () => {
  it("shows the panel open or folded, as its state says", () => {
    expect(presentDevUI(sources()).open).toBe(true);
    expect(presentDevUI(sources({ open: false })).open).toBe(false);
  });

  it("folds the behaviors apart from the settings", () => {
    expect(presentDevUI(sources({ behaviorsOpen: false }))).toMatchObject({
      open: true,
      behaviorsOpen: false,
    });
    expect(presentDevUI(sources({ open: false }))).toMatchObject({
      open: false,
      behaviorsOpen: true,
    });
  });

  it("shows every toggle as its owner holds it", () => {
    expect(presentDevUI(sources())).toMatchObject({
      cardStaminaCostsDisabled: false,
      reproductibilityMapEnabled: false,
      teamColorsEnabled: false,
      weatherOverrideEnabled: false,
    });

    const view = presentDevUI(
      sources({
        cardStaminaCostsDisabled: true,
        settings: createDevSettings({
          reproductibilityMapEnabled: true,
          teamColorsEnabled: true,
        }),
        weatherOverride: { enabled: true, windStrength: 3, degrees: -8 },
      }),
    );
    expect(view).toMatchObject({
      cardStaminaCostsDisabled: true,
      reproductibilityMapEnabled: true,
      teamColorsEnabled: true,
      weatherOverrideEnabled: true,
    });
  });

  it("passes the frame measures through", () => {
    expect(presentDevUI(sources())).toMatchObject({
      fps: 60,
      averageRenderTimeMs: 1.5,
    });
  });

  it("places the speed cursor inside the simulation bounds", () => {
    const view = presentDevUI(
      sources({ speed: { stepsPerSecond: 50, minimum: 0, maximum: 200 } }),
    );
    expect(view.speed).toEqual({ value: 50, normalized: 0.25 });

    const beyond = presentDevUI(
      sources({ speed: { stepsPerSecond: 300, minimum: 0, maximum: 200 } }),
    );
    expect(beyond.speed).toEqual({ value: 200, normalized: 1 });

    const fixed = presentDevUI(
      sources({ speed: { stepsPerSecond: 4, minimum: 4, maximum: 4 } }),
    );
    expect(fixed.speed).toEqual({ value: 4, normalized: 0 });
  });

  it("tracks the live weather while the override is off", () => {
    const view = presentDevUI(sources());
    expect(view.windStrength).toEqual({
      value: 12.5,
      normalized: (12.5 - MIN_OVERRIDE_WIND_STRENGTH) / WIND_SPAN,
    });
    expect(view.degrees).toEqual({
      value: 21,
      normalized: (21 - MIN_OVERRIDE_DEGREES) / DEGREES_SPAN,
    });
  });

  it("ignores the values of a switched-off override", () => {
    const view = presentDevUI(
      sources({
        weatherOverride: { enabled: false, windStrength: 40, degrees: -10 },
      }),
    );
    expect(view.weatherOverrideEnabled).toBe(false);
    expect(view.windStrength.value).toBe(12.5);
    expect(view.degrees.value).toBe(21);
  });

  it("shows the override values while it is on", () => {
    const view = presentDevUI(
      sources({
        weatherOverride: { enabled: true, windStrength: 40, degrees: -10 },
      }),
    );
    expect(view.windStrength.value).toBe(40);
    expect(view.degrees.value).toBe(-10);
  });

  it("is immutable", () => {
    expect(Object.isFrozen(presentDevUI(sources()))).toBe(true);
  });
});

describe("editableWeatherOverride", () => {
  it("starts from the live weather, brought into the slider ranges", () => {
    expect(
      editableWeatherOverride(null, {
        windStrength: MAX_OVERRIDE_WIND_STRENGTH + 30,
        degrees: MIN_OVERRIDE_DEGREES - 30,
      }),
    ).toEqual({
      enabled: false,
      windStrength: MAX_OVERRIDE_WIND_STRENGTH,
      degrees: MIN_OVERRIDE_DEGREES,
    });
  });

  it("keeps the active override", () => {
    const active = { enabled: true, windStrength: 7, degrees: 33 };
    expect(
      editableWeatherOverride(active, { windStrength: 1, degrees: 1 }),
    ).toEqual(active);
  });
});

describe("denormalize", () => {
  it("maps a cursor position onto a range and clamps it", () => {
    expect(denormalize(0.75, 10, 110)).toBe(85);
    expect(denormalize(-1, 10, 110)).toBe(10);
    expect(denormalize(7, 10, 110)).toBe(110);
    expect(denormalize(Number.NaN, 10, 110)).toBe(10);
  });
});
