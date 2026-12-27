import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";
import { DevSettingsResource } from "@/client/code/Core/Contracts/DevSettings.contract";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { defineFrameEvents } from "@/client/code/Core/Events/FrameEvents";
import {
  installCoreState,
  registerCoreClient,
  type CoreClientConfig,
  type CoreStateConfig,
} from "@/client/code/Core/main";
import {
  FrameStatsResource,
  InputStateResource,
  ScreenSizeResource,
  UiLayersResource,
  type PointerPress,
} from "@/client/code/Core/Runtime/ClientResources";
import { FakePlatform } from "@/client/code/Core/Runtime/FakePlatform";
import { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import { SimulationSpeedResource } from "@/client/code/Core/Runtime/RuntimeResources";
import { createUiLayer, registerCoreView } from "./view";

function setup(config: CoreStateConfig & CoreClientConfig = {}) {
  const platform = new FakePlatform(320, 240);
  const runtime = new GameRuntime();
  const stage = new Container();
  installCoreState(runtime, config);
  registerCoreClient(runtime, platform, config);
  registerCoreView(runtime, stage);
  return { platform, runtime, stage, world: runtime.world };
}

describe("Core on the client", () => {
  it("samples the pointer, the screen and the frame rate every frame", () => {
    const { platform, runtime, world } = setup();
    const input = world.resources.get(InputStateResource);
    const screen = world.resources.get(ScreenSizeResource);
    expect(screen).toEqual({ width: 320, height: 240, revision: 1 });

    platform.pointer = { x: 12, y: 34 };
    platform.fps = 48;
    runtime.tick(16);
    expect(input.pointer).toEqual({ x: 12, y: 34, overUi: false });
    expect(world.resources.get(FrameStatsResource).fps).toBe(48);
    expect(screen.revision).toBe(1);

    platform.pointer = null;
    platform.resize(400, 300);
    runtime.tick(16);
    expect(input.pointer).toBeNull();
    expect(screen).toEqual({ width: 400, height: 300, revision: 2 });
  });

  it("samples the keys held at the start of each frame", () => {
    const { platform, runtime, world } = setup();
    const input = world.resources.get(InputStateResource);

    platform.holdKeys("ArrowLeft", "ShiftLeft");
    runtime.tick(16);
    expect([...input.keysHeld]).toEqual(["ArrowLeft", "ShiftLeft"]);

    platform.releaseKeys("ShiftLeft");
    runtime.tick(16);
    expect([...input.keysHeld]).toEqual(["ArrowLeft"]);

    platform.releaseKeys();
    runtime.tick(16);
    expect(input.keysHeld.size).toBe(0);
  });

  it("flags the pointer as over the UI when it hits a UI layer descendant", () => {
    const { platform, runtime, world } = setup();
    const layer = createUiLayer(runtime, "panel");
    const button = new Container();
    layer.addChild(button);

    platform.pointer = { x: 1, y: 1 };
    platform.pointerTarget = button;
    runtime.tick(16);
    expect(world.resources.get(InputStateResource).pointer?.overUi).toBe(true);

    platform.pointerTarget = new Container();
    runtime.tick(16);
    expect(world.resources.get(InputStateResource).pointer?.overUi).toBe(false);
  });

  it("queues presses and keys for the Input phase, then consumes them", () => {
    const { platform, runtime, world } = setup();
    const layer = createUiLayer(runtime, "panel");
    const seen: { presses: PointerPress[]; keys: string[] }[] = [];
    runtime.addSystem({
      name: "test.probe",
      phase: SystemPhase.Input,
      execute: ({ world: probed }) => {
        const input = probed.resources.get(InputStateResource);
        seen.push({
          presses: [...input.pointerPresses],
          keys: [...input.keysPressed],
        });
      },
    });

    platform.press(10, 20);
    platform.pointerTarget = layer;
    platform.press(30, 40, 2);
    platform.pressKey("KeyR");
    runtime.tick(16);
    runtime.tick(16);

    expect(seen[0]).toEqual({
      presses: [
        { button: 0, x: 10, y: 20, overUi: false },
        { button: 2, x: 30, y: 40, overUi: true },
      ],
      keys: ["KeyR"],
    });
    expect(seen[1]).toEqual({ presses: [], keys: [] });
    expect(world.resources.get(InputStateResource).pointerPresses).toEqual([]);
  });

  it("delivers UI intents to the next frame only", () => {
    const { runtime, world } = setup();
    const events = defineFrameEvents<{ ping: { value: number } }>(
      "test.ui-events",
    ).install(world);
    const seen: number[][] = [];
    runtime.addSystem({
      name: "test.probe",
      phase: SystemPhase.Input,
      execute: () => {
        seen.push(events.read("ping").map(({ value }) => value));
      },
    });

    events.emit("ping", { value: 1 });
    events.emit("ping", { value: 2 });
    runtime.tick(16);
    runtime.tick(16);

    expect(seen).toEqual([[1, 2], []]);
  });

  it("clamps the simulation speed it starts with into its bounds", () => {
    const fast = setup({
      simulation: { minSpeed: 1, maxSpeed: 5, initialSpeed: 50 },
    });
    expect(fast.world.resources.get(SimulationSpeedResource)).toEqual({
      stepsPerSecond: 5,
      minimum: 1,
      maximum: 5,
    });

    const inverted = setup({ simulation: { minSpeed: 4, maxSpeed: 2 } });
    expect(inverted.world.resources.get(SimulationSpeedResource)).toEqual({
      stepsPerSecond: 4,
      minimum: 4,
      maximum: 4,
    });
  });

  it("applies dev setting overrides over the defaults", () => {
    const { world } = setup({ devSettings: { teamColorsEnabled: true } });
    expect(world.resources.get(DevSettingsResource)).toEqual({
      reproductibilityMapEnabled: false,
      teamColorsEnabled: true,
      chunkRenderDebugEnabled: false,
    });
  });

  it("detaches platform listeners and UI layers on destroy", () => {
    const { platform, runtime, stage, world } = setup();
    const layers = world.resources.get(UiLayersResource);
    createUiLayer(runtime, "panel");
    expect(platform.listenerCount).toBeGreaterThan(0);
    expect(stage.children).toHaveLength(1);
    expect(layers.size).toBe(1);

    runtime.destroy();

    expect(platform.listenerCount).toBe(0);
    expect(stage.children).toHaveLength(0);
    expect(layers.size).toBe(0);
  });
});
