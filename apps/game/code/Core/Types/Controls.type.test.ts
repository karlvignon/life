import { describe, expect, it } from "vitest";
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
        label: "T",
      },
    });

    expect(controls[GAME_COMMANDS.rotatePlacementClockwise]).toEqual({
      kind: "keyboard",
      code: "KeyT",
      label: "T",
    });
  });

  it("rejects empty bindings", () => {
    expect(() =>
      resolveGameControls({
        [GAME_COMMANDS.rotatePlacementClockwise]: {
          kind: "keyboard",
          code: "",
          label: "R",
        },
      }),
    ).toThrow(RangeError);
  });

  it("rejects a binding whose kind differs from the catalog", () => {
    expect(() =>
      resolveGameControls({
        [GAME_COMMANDS.panCameraUp]: {
          kind: "pointer",
          button: 0,
          label: "Left click",
        } as never,
      }),
    ).toThrow(RangeError);
  });

  it("binds the camera to the arrow keys, with shift to zoom", () => {
    const controls = resolveGameControls();

    expect(controls[GAME_COMMANDS.panCameraUp]).toEqual({
      kind: "keyboard",
      code: "ArrowUp",
      label: "↑",
    });
    expect(controls[GAME_COMMANDS.panCameraLeft].code).toBe("ArrowLeft");
    expect(controls[GAME_COMMANDS.panCameraRight].code).toBe("ArrowRight");
    expect(controls[GAME_COMMANDS.panCameraDown].code).toBe("ArrowDown");
    expect(controls[GAME_COMMANDS.zoomCameraIn]).toEqual({
      kind: "keyboard",
      code: "ArrowUp",
      shift: true,
      label: "Shift + ↑",
    });
    expect(controls[GAME_COMMANDS.zoomCameraOut]).toEqual({
      kind: "keyboard",
      code: "ArrowDown",
      shift: true,
      label: "Shift + ↓",
    });
  });

  it("allows the placement pointer button to be redefined", () => {
    const controls = resolveGameControls({
      [GAME_COMMANDS.placeSelectedCard]: {
        kind: "pointer",
        button: 2,
        label: "Right click",
      },
    });

    expect(controls[GAME_COMMANDS.placeSelectedCard].button).toBe(2);
  });
});
