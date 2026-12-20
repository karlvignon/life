import { describe, expect, it } from "vitest";
import { Controls } from "./Controls.resource";
import { GAME_COMMANDS } from "../Types/Controls.type";

describe("Controls", () => {
  it("resolves initial bindings from configuration", () => {
    const controls = new Controls({
      [GAME_COMMANDS.rotatePlacementClockwise]: {
        kind: "keyboard",
        code: "KeyT",
        label: "T",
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
      label: "T",
    });

    expect(controls.getBinding(GAME_COMMANDS.rotatePlacementClockwise)).toEqual(
      { kind: "keyboard", code: "KeyT", label: "T" },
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

  it("rejects an invalid binding without changing state", () => {
    const controls = new Controls();

    expect(() =>
      controls.setBinding(GAME_COMMANDS.rotatePlacementClockwise, {
        kind: "keyboard",
        code: " ",
        label: "T",
      }),
    ).toThrow(RangeError);
    expect(controls.revision).toBe(0);
  });
});
