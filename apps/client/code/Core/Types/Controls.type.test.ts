import { describe, expect, it } from "vitest";
import { literal, message } from "../I18n/Message";
import {
  DEFAULT_GAME_CONTROLS,
  GAME_COMMANDS,
  resolveGameControls,
} from "./Controls.type";

describe("resolveGameControls", () => {
  it("uses the centralized default bindings", () => {
    expect(resolveGameControls()).toEqual(DEFAULT_GAME_CONTROLS);
  });

  it("allows a command binding to be redefined", () => {
    const controls = resolveGameControls({
      [GAME_COMMANDS.rotatePlacementClockwise]: {
        kind: "keyboard",
        code: "KeyT",
        label: literal("T"),
      },
    });

    expect(controls[GAME_COMMANDS.rotatePlacementClockwise]).toEqual({
      kind: "keyboard",
      code: "KeyT",
      label: literal("T"),
    });
  });

  it("rejects empty bindings", () => {
    expect(() =>
      resolveGameControls({
        [GAME_COMMANDS.rotatePlacementClockwise]: {
          kind: "keyboard",
          code: "",
          label: literal("R"),
        },
      }),
    ).toThrow(RangeError);
  });

  it("rejects a binding without a label", () => {
    expect(() =>
      resolveGameControls({
        [GAME_COMMANDS.rotatePlacementClockwise]: {
          kind: "keyboard",
          code: "KeyR",
          label: literal(" "),
        },
      }),
    ).toThrow(RangeError);
  });

  it("names the pointer buttons with a sentence to translate", () => {
    const controls = resolveGameControls();

    expect(controls[GAME_COMMANDS.placeSelectedCard].label).toEqual(
      message("core:controls.leftClick"),
    );
    expect(controls[GAME_COMMANDS.placeWaypoint].label).toEqual(
      message("core:controls.rightClick"),
    );
  });

  it("rejects a binding whose kind differs from the catalog", () => {
    expect(() =>
      resolveGameControls({
        [GAME_COMMANDS.panCameraUp]: {
          kind: "pointer",
          button: 0,
          label: message("core:controls.leftClick"),
        } as never,
      }),
    ).toThrow(RangeError);
  });

  it("binds the camera to the arrow keys, with shift to zoom", () => {
    const controls = resolveGameControls();

    expect(controls[GAME_COMMANDS.panCameraUp]).toEqual({
      kind: "keyboard",
      code: "ArrowUp",
      label: literal("↑"),
    });
    expect(controls[GAME_COMMANDS.panCameraLeft].code).toBe("ArrowLeft");
    expect(controls[GAME_COMMANDS.panCameraRight].code).toBe("ArrowRight");
    expect(controls[GAME_COMMANDS.panCameraDown].code).toBe("ArrowDown");
    expect(controls[GAME_COMMANDS.zoomCameraIn]).toEqual({
      kind: "keyboard",
      code: "ArrowUp",
      shift: true,
      label: message("core:controls.withShift", { key: "↑" }),
    });
    expect(controls[GAME_COMMANDS.zoomCameraOut]).toEqual({
      kind: "keyboard",
      code: "ArrowDown",
      shift: true,
      label: message("core:controls.withShift", { key: "↓" }),
    });
  });

  it("allows the placement pointer button to be redefined", () => {
    const controls = resolveGameControls({
      [GAME_COMMANDS.placeSelectedCard]: {
        kind: "pointer",
        button: 2,
        label: message("core:controls.rightClick"),
      },
    });

    expect(controls[GAME_COMMANDS.placeSelectedCard].button).toBe(2);
  });

  it("turns the camera with two distinct keys, held without shift", () => {
    const controls = resolveGameControls();
    const left = controls[GAME_COMMANDS.rotateCameraLeft];
    const right = controls[GAME_COMMANDS.rotateCameraRight];

    for (const binding of [left, right]) {
      expect(binding.kind).toBe("keyboard");
      expect(binding.code.trim()).not.toBe("");
      expect(binding.shift ?? false).toBe(false);
    }
    expect(left.code).not.toBe(right.code);
  });

  it("never gives the same key, with the same shift, to two commands", () => {
    const chords = Object.values(resolveGameControls())
      .filter((binding) => binding.kind === "keyboard")
      .map(({ code, shift }) => `${code}:${shift ?? false}`);

    expect(new Set(chords).size).toBe(chords.length);
  });

  it("drags the camera with a button that neither places nor focuses", () => {
    const controls = resolveGameControls();
    const drag = controls[GAME_COMMANDS.dragRotateCamera];

    expect(drag.kind).toBe("pointer");
    // Tenir ce bouton ne doit rien poser ni désigner : il est à lui seul.
    for (const command of [
      GAME_COMMANDS.placeSelectedCard,
      GAME_COMMANDS.placeWaypoint,
      GAME_COMMANDS.focusCamera,
    ]) {
      expect(controls[command].button).not.toBe(drag.button);
    }
  });

  it("focuses the camera with a pointer button named by a sentence to translate", () => {
    const controls = resolveGameControls();

    for (const command of [
      GAME_COMMANDS.focusCamera,
      GAME_COMMANDS.dragRotateCamera,
    ]) {
      const binding = controls[command];
      expect(binding.kind).toBe("pointer");
      expect(Number.isSafeInteger(binding.button)).toBe(true);
      expect(binding.button).toBeGreaterThanOrEqual(0);
      expect(binding.label).toHaveProperty("key");
    }
  });

  it("allows the camera commands to be redefined, within their kind", () => {
    const controls = resolveGameControls({
      [GAME_COMMANDS.rotateCameraLeft]: {
        kind: "keyboard",
        code: "KeyA",
        label: literal("A"),
      },
      [GAME_COMMANDS.dragRotateCamera]: {
        kind: "pointer",
        button: 4,
        label: message("core:controls.middleClick"),
      },
    });

    expect(controls[GAME_COMMANDS.rotateCameraLeft].code).toBe("KeyA");
    expect(controls[GAME_COMMANDS.dragRotateCamera].button).toBe(4);
    expect(() =>
      resolveGameControls({
        [GAME_COMMANDS.focusCamera]: {
          kind: "keyboard",
          code: "KeyF",
          label: literal("F"),
        } as never,
      }),
    ).toThrow(RangeError);
  });
});
