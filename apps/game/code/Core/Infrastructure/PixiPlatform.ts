import type { Application, Container, FederatedPointerEvent } from "pixi.js";
import type { GamePlatform, PlatformPointerPress } from "../Runtime/Platform";

/** Adapte une Application Pixi et le DOM au contrat GamePlatform. */
export class PixiPlatform implements GamePlatform {
  private pointerInside = false;
  private readonly onPointerEnter = (): void => {
    this.pointerInside = true;
  };
  private readonly onPointerLeave = (): void => {
    this.pointerInside = false;
  };

  constructor(private readonly app: Application) {
    this.app.canvas.addEventListener("pointerenter", this.onPointerEnter);
    this.app.canvas.addEventListener("pointermove", this.onPointerEnter);
    this.app.canvas.addEventListener("pointerleave", this.onPointerLeave);
  }

  get stage(): Container {
    return this.app.stage;
  }

  getScreenSize(): { width: number; height: number } {
    return {
      width: this.app.screen.width,
      height: this.app.screen.height,
    };
  }

  getFps(): number {
    return this.app.ticker.FPS;
  }

  getPointerPosition(): { x: number; y: number } | null {
    if (!this.pointerInside) return null;
    const { x, y } = this.app.renderer.events.pointer.global;
    return { x, y };
  }

  hitTest(x: number, y: number): Container | null {
    return this.app.renderer.events.rootBoundary.hitTest(x, y) ?? null;
  }

  onPointerDown(handler: (press: PlatformPointerPress) => void): () => void {
    const listener = (event: FederatedPointerEvent): void => {
      handler({
        button: event.button,
        x: event.global.x,
        y: event.global.y,
        target: (event.target as Container | null) ?? null,
      });
    };
    const dispatch = this.app.renderer.events.rootBoundary.dispatch;
    dispatch.on("pointerdown", listener);
    return () => dispatch.off("pointerdown", listener);
  }

  onKeyDown(handler: (code: string) => void): () => void {
    const listener = (event: KeyboardEvent): void => {
      if (
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isKeyboardInputTarget(event.target)
      ) {
        return;
      }
      handler(event.code);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }

  destroy(): void {
    this.app.canvas.removeEventListener("pointerenter", this.onPointerEnter);
    this.app.canvas.removeEventListener("pointermove", this.onPointerEnter);
    this.app.canvas.removeEventListener("pointerleave", this.onPointerLeave);
  }
}

function isKeyboardInputTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement)
  );
}
