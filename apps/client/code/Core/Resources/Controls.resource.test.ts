import { describe, expect, it } from "vitest";
import { Controls } from "./Controls.resource";
import { literal, message } from "../I18n/Message";
import { GAME_COMMANDS } from "../Types/Controls.type";

describe("Controls", () => {
  it("resolves initial bindings from configuration", () => {
    const controls = new Controls({
      [GAME_COMMANDS.rotatePlacementClockwise]: {
        kind: "keyboard",
        code: "KeyT",
        label: literal("T"),
      },
    });

    expect(
      controls.getBinding(GAME_COMMANDS.rotatePlacementClockwise).code,
    ).toBe("KeyT");
    expect(controls.revision).toBe(0);
  });

  it("updates a binding and bumps the revision", () => {
    const controls = new Controls();

    controls.setBinding(GAME_COMMANDS.rotatePlacementClockwise, {
      kind: "keyboard",
      code: "KeyT",
      label: literal("T"),
    });

    expect(controls.getBinding(GAME_COMMANDS.rotatePlacementClockwise)).toEqual(
      { kind: "keyboard", code: "KeyT", label: literal("T") },
    );
    expect(controls.revision).toBe(1);
  });

  it("keeps the revision when a binding remains unchanged", () => {
    const controls = new Controls();

    controls.setBinding(
      GAME_COMMANDS.placeSelectedCard,
      controls.getBinding(GAME_COMMANDS.placeSelectedCard),
    );

    expect(controls.revision).toBe(0);
  });

  it("keeps the revision when a label names the same sentence", () => {
    const controls = new Controls();
    const zoomIn = GAME_COMMANDS.zoomCameraIn;

    controls.setBinding(zoomIn, {
      kind: "keyboard",
      code: "ArrowUp",
      shift: true,
      label: message("core:controls.withShift", { key: "↑" }),
    });

    expect(controls.revision).toBe(0);
  });

  it("treats a changed label as a new binding", () => {
    const controls = new Controls();
    const zoomIn = GAME_COMMANDS.zoomCameraIn;

    controls.setBinding(zoomIn, {
      kind: "keyboard",
      code: "ArrowUp",
      shift: true,
      label: message("core:controls.withShift", { key: "W" }),
    });

    expect(controls.revision).toBe(1);
  });

  it("rejects an invalid binding without changing state", () => {
    const controls = new Controls();

    expect(() =>
      controls.setBinding(GAME_COMMANDS.rotatePlacementClockwise, {
        kind: "keyboard",
        code: " ",
        label: literal("T"),
      }),
    ).toThrow(RangeError);
    expect(controls.revision).toBe(0);
  });

  it("tells held commands apart by their shift requirement", () => {
    const controls = new Controls();
    const input = (...held: string[]) => ({
      keysHeld: new Set(held),
      keysPressed: [],
    });

    const arrow = input("ArrowUp");
    expect(controls.isHeld(GAME_COMMANDS.panCameraUp, arrow)).toBe(true);
    expect(controls.isHeld(GAME_COMMANDS.zoomCameraIn, arrow)).toBe(false);

    const shifted = input("ArrowUp", "ShiftRight");
    expect(controls.isHeld(GAME_COMMANDS.panCameraUp, shifted)).toBe(false);
    expect(controls.isHeld(GAME_COMMANDS.zoomCameraIn, shifted)).toBe(true);
    expect(controls.isHeld(GAME_COMMANDS.zoomCameraOut, shifted)).toBe(false);
  });

  it("counts the presses of a command through its current binding", () => {
    const controls = new Controls();
    const input = {
      keysHeld: new Set<string>(),
      keysPressed: ["KeyR", "KeyT"],
    };
    const rotate = GAME_COMMANDS.rotatePlacementClockwise;
    expect(controls.countPresses(rotate, input)).toBe(1);

    controls.setBinding(rotate, {
      kind: "keyboard",
      code: "KeyT",
      label: literal("T"),
    });
    expect(controls.countPresses(rotate, input)).toBe(1);
    expect(
      controls.countPresses(rotate, { ...input, keysPressed: ["KeyR"] }),
    ).toBe(0);
  });

  it("treats a changed shift requirement as a new binding", () => {
    const controls = new Controls();
    const rotate = GAME_COMMANDS.rotatePlacementClockwise;

    controls.setBinding(rotate, {
      kind: "keyboard",
      code: "KeyR",
      shift: true,
      label: literal("R"),
    });

    expect(controls.revision).toBe(1);
  });
});
