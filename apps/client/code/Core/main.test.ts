import { describe, expect, it } from "vitest";
import { SystemPhase } from "./ECS/System";
import { installCoreState, registerCoreClient } from "./main";
import {
  createInputState,
  InputStateResource,
  UiLayersResource,
  type InputState,
} from "./Runtime/ClientResources";
import { FakePlatform } from "./Runtime/FakePlatform";
import { GameRuntime } from "./Runtime/GameRuntime";
import type { HitTarget } from "./Runtime/Platform";

const FRAME_MS = 16;

/**
 * Core côté client, sans affichage : une plateforme pilotée par le test, et
 * un système témoin qui note ce que voit la phase Input de chaque frame.
 */
function setup() {
  const platform = new FakePlatform(320, 240);
  const runtime = new GameRuntime();
  installCoreState(runtime);
  registerCoreClient(runtime, platform);
  const input = runtime.world.resources.get(InputStateResource);
  const panel: HitTarget = {};
  runtime.world.resources.get(UiLayersResource).add(panel);
  const seen: Pick<InputState, "wheel">[] = [];
  runtime.addSystem({
    name: "test.probe",
    phase: SystemPhase.Input,
    execute: () => {
      seen.push({ wheel: input.wheel });
    },
  });
  return {
    platform,
    runtime,
    input,
    seen,
    frame: () => runtime.tick(FRAME_MS),
    /** Met un panneau d'interface sous le pointeur, ou l'en retire. */
    hoverPanel(hovered: boolean): void {
      platform.pointerTarget = hovered ? panel : null;
    },
  };
}

describe("the inputs of a frame", () => {
  it("start with nothing held, pressed, turned or moved", () => {
    expect(createInputState()).toEqual({
      pointer: null,
      pointerMotion: { x: 0, y: 0 },
      pointerPresses: [],
      buttonsHeld: new Set(),
      wheel: 0,
      keysPressed: [],
      keysHeld: new Set(),
    });
  });
});

describe("Core on the client, without a renderer", () => {
  it("adds up the wheel turned between two frames, then starts again from zero", () => {
    const game = setup();

    game.platform.wheel(1);
    game.platform.wheel(2);
    game.frame();
    expect(game.seen.at(-1)?.wheel).toBe(3);
    // La fin de frame a consommé la molette.
    expect(game.input.wheel).toBe(0);

    game.frame();
    expect(game.seen.at(-1)?.wheel).toBe(0);

    // Dans les deux sens : les crans s'annulent.
    game.platform.wheel(-2);
    game.platform.wheel(0.5);
    game.frame();
    expect(game.seen.at(-1)?.wheel).toBe(-1.5);
  });

  it("ignores the wheel while the pointer is over the interface", () => {
    const game = setup();
    game.platform.pointer = { x: 10, y: 10 };
    game.hoverPanel(true);
    game.frame();
    expect(game.input.pointer?.overUi).toBe(true);

    game.platform.wheel(1);
    game.frame();
    expect(game.seen.at(-1)?.wheel).toBe(0);

    // Le pointeur revient sur la carte : la molette est de nouveau pour elle.
    game.hoverPanel(false);
    game.frame();
    game.platform.wheel(1);
    game.frame();
    expect(game.seen.at(-1)?.wheel).toBe(1);
  });

  it("measures how far the pointer moved since the previous frame", () => {
    const game = setup();
    game.platform.pointer = { x: 10, y: 20 };
    game.frame();

    game.platform.pointer = { x: 25, y: 12 };
    game.frame();
    expect(game.input.pointerMotion).toEqual({ x: 15, y: -8 });

    // Immobile : plus aucun déplacement, sans report de la frame d'avant.
    game.frame();
    expect(game.input.pointerMotion).toEqual({ x: 0, y: 0 });
  });

  it("sees no motion when the pointer has just entered the surface", () => {
    const game = setup();

    game.frame();
    expect(game.input.pointerMotion).toEqual({ x: 0, y: 0 });

    game.platform.pointer = { x: 200, y: 100 };
    game.frame();
    expect(game.input.pointerMotion).toEqual({ x: 0, y: 0 });

    // Il sort, puis revient ailleurs : ce n'est pas un déplacement.
    game.platform.pointer = null;
    game.frame();
    expect(game.input.pointerMotion).toEqual({ x: 0, y: 0 });
    game.platform.pointer = { x: 20, y: 30 };
    game.frame();
    expect(game.input.pointerMotion).toEqual({ x: 0, y: 0 });

    game.platform.pointer = { x: 21, y: 32 };
    game.frame();
    expect(game.input.pointerMotion).toEqual({ x: 1, y: 2 });
  });

  it("samples the pointer buttons held at the start of each frame", () => {
    const game = setup();

    game.platform.holdButtons(1, 2);
    game.frame();
    expect([...game.input.buttonsHeld]).toEqual([1, 2]);

    game.platform.releaseButtons(1);
    game.frame();
    expect([...game.input.buttonsHeld]).toEqual([2]);

    game.platform.releaseButtons();
    game.frame();
    expect(game.input.buttonsHeld.size).toBe(0);
  });

  it("stops listening to the wheel on destroy", () => {
    const game = setup();
    expect(game.platform.listenerCount).toBeGreaterThan(0);

    game.runtime.destroy();
    game.platform.wheel(3);

    expect(game.platform.listenerCount).toBe(0);
    expect(game.input.wheel).toBe(0);
  });
});
