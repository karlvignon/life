import type { System } from "../ECS/System";
import { SystemPhase } from "../ECS/System";
import { isInsideUiLayer } from "../Runtime/UiLayers";
import {
  FrameStatsResource,
  InputStateResource,
  PlatformResource,
  ScreenSizeResource,
  UiLayersResource,
} from "../Runtime/ClientResources";

const NO_MOTION = Object.freeze({ x: 0, y: 0 });

/** Échantillonne l'état continu de la plateforme en début de frame. */
export class InputSystem implements System {
  readonly name = "core.input";
  readonly phase = SystemPhase.Input;
  readonly priority = -100;
  readonly reads = [PlatformResource, UiLayersResource] as const;
  readonly writes = [
    InputStateResource,
    ScreenSizeResource,
    FrameStatsResource,
  ] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const platform = world.resources.get(PlatformResource);
    const input = world.resources.get(InputStateResource);
    input.keysHeld.clear();
    for (const code of platform.getHeldKeys()) input.keysHeld.add(code);
    input.buttonsHeld.clear();
    for (const button of platform.getHeldButtons()) {
      input.buttonsHeld.add(button);
    }
    const position = platform.getPointerPosition();
    const previous = input.pointer;
    input.pointerMotion =
      position && previous
        ? { x: position.x - previous.x, y: position.y - previous.y }
        : NO_MOTION;
    input.pointer = position && {
      ...position,
      overUi: isInsideUiLayer(
        platform.hitTest(position.x, position.y),
        world.resources.get(UiLayersResource),
      ),
    };
    world.resources.get(FrameStatsResource).fps = platform.getFps();

    const screen = world.resources.get(ScreenSizeResource);
    const { width, height } = platform.getScreenSize();
    if (width !== screen.width || height !== screen.height) {
      screen.width = width;
      screen.height = height;
      screen.revision++;
    }
  }
}
